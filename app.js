(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const app = document.querySelector('.app');
  const paper = $('paper'), preview = $('preview'), stateEl = $('state'), toc = $('toc'), root = document.documentElement;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  };
  root.classList.toggle('desktop', !!window.desktop); root.classList.toggle('mac', window.desktop?.platform === 'darwin');

  // ---------- Edytor ----------
  const isList = (l) => /^\s*([-*+]|\d+[.)])\s/.test(l);
  const phrases = () => ({
    'Search:': t('Szukaj:'), '(Use /re/ syntax for regexp search)': t('Enter: następne, Shift+Enter: poprzednie, Esc: zamknij'),
    'Replace:': t('Zamień:'), 'Replace all:': t('Zamień wszystkie:'), 'With:': t('Na:'), 'Replace with:': t('Zamień na:'), 'Replace?': t('Zamienić?'),
    Yes: t('Tak'), No: t('Nie'), All: t('Wszystkie'), Stop: t('Koniec'),
  });
  const cm = CodeMirror.fromTextArea($('src'), {
    mode: { name: 'gfm', gitHubSpice: false }, lineWrapping: true, tabSize: 4, indentUnit: 4,
    extraKeys: {
      Enter: 'newlineAndIndentContinueMarkdownList',
      Tab: (c) => c.execCommand(c.somethingSelected() || isList(c.getLine(c.getCursor().line)) ? 'indentMore' : 'insertSoftTab'),
      'Shift-Tab': 'indentLess', 'Ctrl-F': 'findPersistent', 'Cmd-F': 'findPersistent', 'Ctrl-H': 'replace',
    },
    phrases: phrases(),
  });
  cm.getInputField().setAttribute('aria-label', t('Treść markdown'));
  onLang(() => { cm.setOption('phrases', phrases()); cm.getInputField().setAttribute('aria-label', t('Treść markdown')); });

  // ---------- Stan dokumentu ----------
  // Aktywna karta z tabs.js. Jej tekst jest w edytorze, a dokument na kartce.
  let doc = null;
  const bareName = (n) => n.replace(/\.(md|markdown|txt)$/i, '');
  const cleanName = (n) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim();
  // Nazwa nowego dokumentu bierze się z pierwszego nagłówka.
  const safeName = (b = doc) => cleanName(b.untitled ? (b.cdoc.getValue().match(/^#{1,6}\s+(.+)$/m)?.[1] || '').replace(/[*_`~#]/g, '').slice(0, 80) || b.name : bareName(b.name)) || t('Bez nazwy');

  function showState() {
    if (!doc) return;
    tabs.touch(doc);
    stateEl.textContent = doc.dirty ? t('Niezapisane zmiany') : doc.handle ? t('Zapisano') : '';
    stateEl.classList.toggle('dirty', doc.dirty);
    document.title = `${doc.dirty ? '● ' : ''}${doc.name} – MD Manufaktura`;
  }
  function leave(b) { flush(); b.top = preview.scrollTop; }
  function enter(b) {
    doc = b;
    if (cm.getDoc() !== b.cdoc) cm.swapDoc(b.cdoc);
    paper.replaceChildren(); shown = []; rest = ''; tocKey = null;
    images.opened(); render(); showState();
    preview.scrollTop = b.top || 0; find.refresh(); ws.mark(b.at);
  }

  // ---------- Podgląd ----------
  DOMPurify.addHook('afterSanitizeAttributes', (el) => {
    if (el.tagName === 'A' && el.hasAttribute('href') && !el.getAttribute('href').startsWith('#')) {
      el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer');
    }
    // Nazwy z dokumentu dostają przedrostek, żeby nagłówek „Menu” ani <div class="tab"> nie trafiły na style i elementy aplikacji.
    // Przy zapisie do markdown zdejmuje go cleanTag w markdown.js.
    if (el instanceof HTMLElement) {
      if (el.id) el.id = 'md-' + el.id;
      if (el.className) el.className = el.className.trim().split(/\s+/).map((c) => (/^(language-.*|page-break)$/.test(c) ? c : 'md-' + c)).join(' ');
    }
  });
  // Ramka z uwagą: cytat, który zaczyna się od [!NOTE], [!TIP] itd., tak jak na GitHubie.
  marked.use({ renderer: { blockquote({ tokens }) {
    const html = this.parser.parse(tokens), m = html.match(/^<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|(?=<\/p>))/);
    return m ? `<blockquote data-alert="${m[1]}">\n${('<p>' + html.slice(m[0].length)).replace(/^<p><\/p>\s*/, '')}</blockquote>\n` : `<blockquote>\n${html}</blockquote>\n`;
  } } });
  const CLEAN = { FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'dialog'], FORBID_ATTR: ['style', 'data-md-src'] };
  const VOID = /^(area|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  function openTags(html) {
    let d = 0;
    for (const [, close, tag, self] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z][\w-]*)[^>]*?(\/?)>/gi)) {
      if (!VOID.test(tag) && !self) d += close ? -1 : 1;
    }
    return d;
  }
  // Dzieli dokument na bloki. Każdy pamięta swoje źródło (lead + body + tail), więc edycja jednego
  // bloku w dokumencie nie zmienia zapisu pozostałych. HTML otwarty w jednym bloku i zamknięty
  // w dalszym (np. <details>) zostaje w całości.
  function blocks(src) {
    const out = [];
    let pos = 0, group = [], start = 0, depth = 0, lead = '';
    const add = (html, locked) => {
      const raw = src.slice(start, pos), tail = raw.match(/\s*$/)[0];
      if (html.trim()) { out.push({ html, locked, lead, body: raw.slice(0, raw.length - tail.length), tail }); lead = ''; }
      else if (!raw.trim() && !lead && out.length) out[out.length - 1].tail += raw;
      else lead += raw;
      group = [];
    };
    const push = () => add(marked.parser(group), group.some((t) => t.type === 'html' || (t.type === 'code' && /^mermaid(\s|$)/.test(t.lang || ''))));
    for (const t of marked.lexer(src)) {
      if (!group.length) start = pos;
      pos += t.raw.length;
      if (!depth && t.type === 'html' && /^\s*<!--\s*pagebreak\s*-->\s*$/i.test(t.raw)) { add('<div class="page-break"></div>', true); continue; }
      group.push(t);
      if (t.type === 'html') depth = Math.max(0, depth + openTags(t.raw));
      if (!depth) push();
    }
    if (group.length) push();
    return { list: out, rest: lead, exact: pos === src.length };
  }

  const images = createImages({ paper, bar: $('imgBar'), current: () => doc, workspace: () => ws, changed: () => tabs.persist(doc) });
  const diagrams = createDiagrams({
    paper,
    // Podmiana kodu na rysunek nie jest zmianą dokumentu.
    swap(fn) { mark(watcher.takeRecords()); fn(); watcher.takeRecords(); },
    changed: () => { anchors = null; layout.pages(); },
    label: (code) => (diagramEditor.can(code) ? t('Edytuj') : t('Edytuj kod')),
  });
  const diagramEditor = createDiagramEditor({ svg: diagrams.svg, menu: (items, at) => shell.openMenu(items, at) });
  let shown = [], rest = '', anchors = null, timer = 0;
  const flat = (s) => s.replace(/<br>\s*(?=<\/t[dh]>)/g, '').replace(/\s+(?=<\/?(p|li|ul|ol|h[1-6]|t[dh]|blockquote|pre|table)\b)/g, '').replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
  function makeBlock(b) {
    const el = document.createElement('div');
    el.className = 'blk';
    el.innerHTML = DOMPurify.sanitize(b.html, CLEAN);
    // Blok, którego nie da się wiernie zapisać z powrotem, edytuje się tylko w kodzie.
    if (b.locked || flat(DOMPurify.sanitize(marked.parse(toMarkdown(el, b.body)), CLEAN)) !== flat(el.innerHTML)) {
      el.contentEditable = 'false';
      // Widoczny podpis rysuje styles.css, żeby nie dokładać do dokumentu własnych elementów.
      if (!el.querySelector('.page-break') && el.innerHTML.trim()) { el.dataset.source = t('Edytuj kod'); el.title = t('Ten fragment zmienisz w kodzie. Kliknij „Edytuj kod” albo dwa razy fragment.'); }
    } else el.querySelectorAll('input[type=checkbox]').forEach((c) => { c.disabled = false; });
    el.querySelectorAll('pre code[class*="language-"]').forEach((c) => {
      const lang = (c.className.match(/language-(\S+)/) || [])[1];
      if (hljs.getLanguage(lang)) hljs.highlightElement(c);
    });
    images.mark(el); diagrams.mark(el);
    if (el.contentEditable === 'false' && el.querySelector(':scope>figure[data-mermaid],:scope>pre>code.language-mermaid')) {
      el.dataset.diagram = '1';
      if (diagramEditor.can(b.body.split('\n').slice(1, -1).join('\n'))) { el.dataset.source = t('Edytuj'); el.title = t('Kliknij „Edytuj” albo dwa razy diagram.'); }
    }
    return el;
  }
  function setShown(list) {
    let line = 0;
    const nl = (s) => (s.match(/\n/g) || []).length;
    for (const b of list) { line += nl(b.lead); b.line = line; line += nl(b.body) + nl(b.tail); b.el._b = b; }
    shown = list; anchors = null;
  }
  function render() {
    clearTimeout(timer); timer = 0;
    const got = blocks(cm.getValue()), next = got.list, n = next.length, m = shown.length;
    rest = got.rest;
    paper.contentEditable = String(got.exact);
    // Podmieniamy tylko zmieniony fragment, żeby obrazy nie migały.
    let a = 0, z = 0;
    while (a < m && a < n && shown[a].html === next[a].html) { next[a].el = shown[a].el; a++; }
    while (z < m - a && z < n - a && shown[m - 1 - z].html === next[n - 1 - z].html) { next[n - 1 - z].el = shown[m - 1 - z].el; z++; }
    const stay = new Set(next.map((b) => b.el));
    for (const c of [...paper.childNodes]) if (!stay.has(c)) c.remove();
    const before = z ? next[n - z].el : null;
    next.slice(a, n - z).forEach((b) => { b.el = makeBlock(b); paper.insertBefore(b.el, before); });
    setShown(next);
    touched = false; clearTimeout(visualTimer); dirtyEls.clear(); watcher.takeRecords();
    outline(); stats(); images.load(); find.refresh();
  }

  // ---------- Edycja w dokumencie ----------
  let touched = false, visualTimer = 0, asking = false;
  const dirtyEls = new Set();
  const mark = (recs) => {
    for (const r of recs) {
      let n = r.target;
      while (n && n !== paper && n.parentNode !== paper) n = n.parentNode;
      if (n && n !== paper) dirtyEls.add(n);
    }
  };
  const watcher = new MutationObserver(mark);
  watcher.observe(paper, { subtree: true, childList: true, characterData: true });
  function changed(el) {
    if (el) dirtyEls.add(el);
    touched = true;
    clearTimeout(visualTimer); visualTimer = setTimeout(syncVisual, 250);
  }
  // Przenosi zmiany z dokumentu do kodu: na nowo zapisuje tylko zmienione bloki.
  function syncVisual() {
    clearTimeout(visualTimer);
    mark(watcher.takeRecords());
    if (!touched) return;
    touched = false;
    const old = shown.map((b) => b.el), next = [];
    let carry = '';
    const keepLead = (b) => { if (b.lead.trim()) carry += b.lead.trimEnd() + '\n\n'; };
    const orphans = new Map();
    for (const b of shown) {
      if (b.el.parentNode !== paper) keepLead(b);
      else if (carry) { orphans.set(b.el, carry); carry = ''; }
    }
    if (carry) rest = '\n\n' + carry.trimEnd() + (rest || '\n');
    carry = '';
    for (const node of [...paper.childNodes]) {
      let el = node;
      if (node.nodeType !== 1) { if (!node.data?.trim()) continue; el = document.createElement('div'); node.replaceWith(el); el.append(node); }
      const b = el._b && el._b.el === el ? el._b : null;
      let now = b;
      if (!b || dirtyEls.has(el)) {
        const box = document.createElement('div');
        if (!el.classList.contains('blk')) box.append(el.cloneNode(true));
        const body = b && el.dataset.diagram && el.firstElementChild ? b.body : toMarkdown(box.firstChild ? box : el, b?.body);
        now = { el, html: null, lead: b?.lead || '', body, tail: b?.tail || '' };
        if (!body) { keepLead(now); el._b = { ...now, lead: '' }; continue; }
      }
      now.lead = (orphans.get(el) || '') + carry + now.lead; carry = '';
      next.push(now);
    }
    if (carry) rest = '\n\n' + carry.trimEnd() + (rest || '\n');
    next.forEach((b, i) => {
      const f = next[i + 1];
      if (!f) { if (!cm.getValue()) b.tail = '\n'; return; }
      const same = b.html !== null && f.html !== null && old.indexOf(f.el) === old.indexOf(b.el) + 1;
      const gap = (b.tail + f.lead).match(/^\s*/)[0].split('\n').length - 1;
      if (!same && gap < 2) b.tail += '\n'.repeat(2 - gap);
    });
    dirtyEls.clear();
    setShown(next); watcher.takeRecords();
    const from = cm.getValue(), to = next.map((b) => b.lead + b.body + b.tail).join('') + rest;
    if (from !== to) {
      let p = 0, s = 0;
      const max = Math.min(from.length, to.length);
      while (p < max && from[p] === to[p]) p++;
      while (s < max - p && from[from.length - 1 - s] === to[to.length - 1 - s]) s++;
      cm.replaceRange(to.slice(p, to.length - s), cm.posFromIndex(p), cm.posFromIndex(from.length - s), '+visual');
    }
    images.mark(paper); images.load();
    outline(); stats(); showState(); find.refresh();
  }
  function undo(dir) {
    flush();
    const a = paper.textContent;
    if (dir < 0) cm.undo(); else cm.redo();
    refresh();
    // Kursor trafia na koniec cofniętej zmiany.
    const b = paper.textContent;
    let s = 0;
    while (s < Math.min(a.length, b.length) && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    let left = b.length - s, node = null;
    const walk = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { node = walk.currentNode; if (left <= node.length) break; left -= node.length; }
    paper.focus({ preventScroll: true });
    if (node) { getSelection().collapse(node, Math.min(left, node.length)); node.parentElement.scrollIntoView({ block: 'nearest' }); }
  }
  paper.addEventListener('focusout', (e) => {
    if (asking || !document.hasFocus() || paper.contains(e.relatedTarget) || shell.inside(e.relatedTarget)) return;
    syncVisual();
    if (shown.length !== paper.childNodes.length || shown.some((b) => b.html === null)) render();
  });
  function cleanPaste(html) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    d.querySelectorAll('b[style*="font-weight:normal"],b[style*="font-weight: normal"]').forEach((b) => b.replaceWith(...b.childNodes));
    // Skopiowany diagram wraca jako kod. Rysunek powstanie z niego na nowo.
    d.querySelectorAll('[class]').forEach((n) => n.removeAttribute('class'));
    d.querySelectorAll('figure[data-mermaid]').forEach((f) => {
      const pre = document.createElement('pre'), c = pre.appendChild(document.createElement('code'));
      c.className = 'language-mermaid'; c.textContent = f.dataset.mermaid; f.replaceWith(pre);
    });
    d.querySelectorAll('img[data-md-src]').forEach((i) => { i.setAttribute('src', i.dataset.mdSrc); i.dataset.keep = '1'; });
    d.querySelectorAll('img').forEach((i) => { if (!i.dataset.keep && !/^https?:/i.test(i.getAttribute('src') || '')) i.remove(); });
    return DOMPurify.sanitize(d.body.innerHTML, {
      ALLOWED_TAGS: 'a b strong i em s strike del code pre p br hr h1 h2 h3 h4 h5 h6 ul ol li blockquote img table thead tbody tr th td'.split(' '),
      ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'align', 'start', 'class', 'data-alert'], ALLOW_DATA_ATTR: false,
    });
  }
  let picker;
  async function ask(what) {
    asking = true;
    try { return await picker(what); } finally { asking = false; }
  }
  const visual = createVisual({ paper, changed, undo, ask, clean: cleanPaste });
  picker = createPicker({ images, urlFor: visual.urlFor });

  let tocKey = null;
  const headings = () => paper.querySelectorAll('h1,h2,h3,h4,h5,h6');
  function outline() {
    const used = new Set(), list = [];
    headings().forEach((h, i) => {
      const text = h.textContent.trim();
      const base = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-') || 'sekcja';
      let id = base;
      for (let k = 1; used.has(id); k++) id = `${base}-${k}`;
      used.add(id); h.id = 'md-' + id;
      if (text) list.push([i, +h.tagName[1], text]);
    });
    const key = JSON.stringify(list);
    if (key === tocKey) return;
    tocKey = key;
    const items = list.map(([i, level, text]) => {
      const b = document.createElement('button');
      b.textContent = text; b.title = text;
      b.style.paddingLeft = 10 + (level - 1) * 14 + 'px';
      b.addEventListener('click', () => goTo(headings()[i]));
      b.dataset.i = i;
      return b;
    });
    if (!items.length) { const p = document.createElement('p'); p.textContent = t('Dodaj nagłówek, a pojawi się tutaj.'); items.push(p); }
    toc.replaceChildren(...items);
    markToc();
  }
  // Podświetla w spisie treści sekcję widoczną u góry.
  let tocFrame = 0;
  function markToc() {
    cancelAnimationFrame(tocFrame);
    tocFrame = requestAnimationFrame(() => {
      const hs = [...headings()], code = app.dataset.view === 'edit';
      const edge = code ? cm.lineAtHeight(cm.getScrollInfo().top + 60, 'local') : preview.getBoundingClientRect().top + 60;
      const place = (h) => (code ? shown.find((b) => b.el.contains(h))?.line ?? 0 : h.getBoundingClientRect().top);
      let on = null;
      for (const b of toc.querySelectorAll('button')) { if (on && place(hs[b.dataset.i]) > edge) break; on = b; }
      toc.querySelectorAll('.on').forEach((b) => { if (b !== on) b.classList.remove('on'); });
      if (on && !on.classList.contains('on')) { on.classList.add('on'); on.scrollIntoView({ block: 'nearest' }); }
    });
  }
  function stats() {
    layout.pages();
    const v = cm.getValue(), w = (v.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
    $('words').textContent = count(w, 'słowo', 'słowa', 'słów');
    $('chars').textContent = count(v.length, 'znak', 'znaki', 'znaków');
  }
  function refresh() { render(); showState(); }
  cm.on('change', (_, c) => {
    if (c.origin === 'setValue' || c.origin === '+visual') return;
    clearTimeout(timer); timer = setTimeout(refresh, Math.min(600, 100 + cm.lineCount() / 20));
  });
  const flush = () => { syncVisual(); if (timer) refresh(); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  // ---------- Wspólne przewijanie ----------
  let driver = 'editor'; // panel, którym przewija użytkownik
  for (const [el, who] of [[document.querySelector('.editor'), 'editor'], [preview, 'preview']]) {
    for (const ev of ['pointerenter', 'pointerdown', 'wheel', 'touchstart', 'keydown']) el.addEventListener(ev, () => { driver = who; }, { passive: true });
  }
  function points() {
    if (anchors) return anchors;
    const top = preview.getBoundingClientRect().top - preview.scrollTop;
    anchors = [{ line: 0, y: 0 }];
    for (const b of shown) if (b.line > anchors[anchors.length - 1].line) anchors.push({ line: b.line, y: b.el.getBoundingClientRect().top - top });
    anchors.push({ line: Math.max(cm.lineCount(), anchors[anchors.length - 1].line + 1), y: preview.scrollHeight });
    return anchors;
  }
  function lerp(v, from, to) {
    const p = points();
    let i = 0;
    while (i < p.length - 2 && p[i + 1][from] <= v) i++;
    const a = p[i], b = p[i + 1];
    return a[to] + (b[to] - a[to]) * Math.min(1, Math.max(0, (v - a[from]) / Math.max(1e-6, b[from] - a[from])));
  }
  const atEnd = (top, client, full) => top > 0 && top + client >= full - 2;
  cm.on('scroll', () => {
    if (driver !== 'editor' || app.dataset.view !== 'split') return;
    const s = cm.getScrollInfo();
    if (atEnd(s.top, s.clientHeight, s.height)) { preview.scrollTop = preview.scrollHeight; return; }
    const line = cm.lineAtHeight(s.top, 'local'), y = cm.heightAtLine(line, 'local');
    const h = Math.max(1, cm.heightAtLine(line + 1, 'local') - y);
    preview.scrollTop = lerp(line + Math.max(0, (s.top - y) / h), 'line', 'y');
  });
  preview.addEventListener('scroll', () => {
    if (driver !== 'preview' || app.dataset.view !== 'split') return;
    if (atEnd(preview.scrollTop, preview.clientHeight, preview.scrollHeight)) { cm.scrollTo(null, cm.getScrollInfo().height); return; }
    const l = lerp(preview.scrollTop, 'y', 'line'), n = Math.min(cm.lastLine(), Math.floor(l)), y = cm.heightAtLine(n, 'local');
    cm.scrollTo(null, y + (cm.heightAtLine(n + 1, 'local') - y) * (l - n));
  });
  new ResizeObserver(() => { anchors = null; }).observe(paper);
  cm.on('scroll', markToc);
  preview.addEventListener('scroll', markToc);

  function goTo(el) {
    driver = 'none';
    preview.scrollTop += el.getBoundingClientRect().top - preview.getBoundingClientRect().top - 16;
    const b = shown.find((x) => x.el.contains(el));
    if (b && app.dataset.view !== 'read') {
      cm.scrollTo(null, cm.heightAtLine(b.line, 'local'));
      cm.setCursor({ line: b.line, ch: (cm.getLine(b.line) || '').length }, null, { scroll: false });
      cm.focus();
    }
  }
  paper.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    let id = a.getAttribute('href').slice(1);
    try { id = decodeURIComponent(id); } catch { /* zostaje surowy */ }
    const t = [...paper.querySelectorAll('[id]')].find((x) => x.id === 'md-' + id);
    if (t) goTo(t);
  });

  // Fragment, którego dokument nie zapisałby bez strat, otwiera się w kodzie obok, od razu zaznaczony.
  function editSource(el) {
    flush();
    const b = shown.find((x) => x.el.contains(el));
    if (!b) return;
    const last = b.line + b.body.split('\n').length - 1;
    if (app.dataset.view === 'read') setView(shell.narrow.matches ? 'edit' : 'split', true);
    driver = 'editor';
    cm.setSelection({ line: b.line, ch: 0 }, { line: last, ch: cm.getLine(last).length }, { scroll: false });
    cm.scrollIntoView({ from: { line: b.line, ch: 0 }, to: { line: last, ch: 0 } }, 120);
    cm.focus();
  }
  // Diagram otwiera się w swoim oknie, a gdy jest zbyt złożony lub ma błąd, w kodzie.
  async function editDiagram(el) {
    const fig = el.matches('figure') ? el : el.querySelector(':scope>figure[data-mermaid]'), code = fig?.dataset.mermaid;
    if (!fig || !diagramEditor.can(code)) { editSource(el); return; }
    const got = await diagramEditor.open(code);
    if (!got) return;
    let blk = fig.closest('.blk');
    if (got.code !== code) {
      flush();
      // Dokument mógł się w tym czasie wczytać na nowo, wtedy szukamy tego samego diagramu.
      const now = fig.isConnected ? fig : [...paper.querySelectorAll('figure[data-mermaid]')].find((f) => f.dataset.mermaid === code), b = now && shown.find((x) => x.el.contains(now));
      if (!b) { toast(t('Tego diagramu nie ma już w dokumencie.')); return; }
      blk = b.el;
      if (blk.dataset.diagram) {
        const lines = b.body.split('\n').length;
        cm.replaceRange(got.code, { line: b.line + 1, ch: 0 }, { line: b.line + lines - 2, ch: cm.getLine(b.line + lines - 2).length });
        const at = b.line; refresh(); blk = shown.find((x) => x.line === at)?.el;
      } else { now.dataset.mermaid = got.code; changed(blk); syncVisual(); const i = shown.findIndex((x) => x.el === blk); render(); blk = shown[i]?.el; }
    }
    if (got.source && blk) editSource(blk);
  }
  const editLocked = (el) => (el.dataset.diagram || el.matches('figure') ? editDiagram(el) : editSource(el));
  const onLabel = (e, el) => {
    const s = getComputedStyle(el, '::after'), r = el.getBoundingClientRect(), k = r.width / el.offsetWidth || 1;
    return e.clientX >= r.right - (parseFloat(s.right) + parseFloat(s.width)) * k && e.clientX <= r.right && e.clientY >= r.top + parseFloat(s.top) * k && e.clientY <= r.top + (parseFloat(s.top) + parseFloat(s.height)) * k;
  };
  paper.addEventListener('click', (e) => { if (e.target.dataset?.source && onLabel(e, e.target)) { e.preventDefault(); editLocked(e.target); } });
  paper.addEventListener('dblclick', (e) => { const el = e.target.closest('[data-source]'); if (el) { e.preventDefault(); editLocked(el); } });

  const layout = createLayout({ cm, paper, preview, store, blocks: () => shown, moved: (still) => { anchors = null; if (still) driver = 'none'; } });

  // ---------- Formatowanie ----------
  const code = createFormat({ cm, ask });
  let active = 'code'; // część, w której ostatnio pisano
  document.querySelector('.editor').addEventListener('focusin', () => { active = 'code'; showTools(); });
  paper.addEventListener('focusin', () => { active = 'visual'; });
  const showTools = () => { $('tableTools').hidden = active !== 'visual' || !visual.inTable(); };
  document.addEventListener('selectionchange', showTools);
  document.querySelectorAll('.tools').forEach((bar) => {
    bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cmd]');
      if (!b) return;
      if (b.dataset.cmd === 'diagram') { shell.run('insert.diagram'); return; }
      const v = app.dataset.view;
      if (v === 'read' || (v === 'split' && active === 'visual')) { driver = 'preview'; visual.run(b.dataset.cmd); return; }
      if (!code.has(b.dataset.cmd)) return;
      driver = 'editor';
      code.run(b.dataset.cmd);
      cm.focus();
    });
  });
  const keys = {};
  for (const [k, c] of Object.entries({ B: 'bold', I: 'italic', E: 'code', K: 'link' })) keys[`Ctrl-${k}`] = keys[`Cmd-${k}`] = () => code.run(c);
  cm.addKeyMap(keys);


  // ---------- Widok i motyw ----------
  function setView(v, save) {
    flush();
    app.dataset.view = v;
    document.querySelectorAll('.views button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v));
    if (v === 'edit') find.close();
    anchors = null; cm.refresh(); markToc();
    if (save) { store.set('mdedit.lastView', v); shell.refresh(); }
  }
  document.querySelector('.views').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view, true); });
  // Dokument ma własny motyw. PDF i wydruk go nie używają.
  const sheet = $('sheet');
  let paperMode = 'auto';
  function showTheme() {
    sheet.dataset.theme = paperMode === 'auto' ? root.dataset.theme : paperMode;
    document.querySelectorAll('[data-paper]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.paper === paperMode));
    $('theme').querySelector('use').setAttribute('href', root.dataset.theme === 'dark' ? '#i-sun' : '#i-moon');
    const css = getComputedStyle(root);
    window.desktop?.chrome?.(css.getPropertyValue('--bg').trim(), css.getPropertyValue('--text').trim());
  }
  const setTheme = (v) => { root.dataset.theme = v; store.set('mdedit.theme', v); showTheme(); shell.refresh(); };
  const setPaper = (v) => { paperMode = v; store.set('mdedit.paper', v); showTheme(); shell.refresh(); };
  $('theme').addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));
  $('paperTheme').addEventListener('click', (e) => { const b = e.target.closest('[data-paper]'); if (b) setPaper(b.dataset.paper); });
  if (['light', 'dark'].includes(store.get('mdedit.paper'))) paperMode = store.get('mdedit.paper');
  $('langNow').addEventListener('click', () => setLang(lang() === 'pl' ? 'en' : 'pl'));
  const showLang = () => { $('langNow').textContent = lang().toUpperCase(); };
  onLang(() => { showLang(); tocKey = null; outline(); stats(); showState(); tabs.draw(); });

  const fonts = createFonts({ sheet, onchange: () => { anchors = null; layout.drawSheets(); layout.pages(); } });
  paper.addEventListener('load', layout.pages, true);

  // Szerokość panelu bocznego
  const SIDE = { min: 200, max: 480, base: 264 }, sideSize = $('sideSize');
  let sideW = SIDE.base;
  function setSide(w, save) {
    sideW = Math.min(SIDE.max, Math.max(SIDE.min, Math.round(+w) || SIDE.base));
    app.style.setProperty('--side', sideW + 'px'); sideSize.setAttribute('aria-valuenow', sideW);
    if (save) { store.set('mdedit.side', sideW); cm.refresh(); }
  }
  sideSize.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); sideSize.setPointerCapture(e.pointerId); sideSize.classList.add('on'); });
  sideSize.addEventListener('pointermove', (e) => { if (sideSize.classList.contains('on')) setSide(e.clientX - sideSize.parentElement.getBoundingClientRect().left); });
  sideSize.addEventListener('lostpointercapture', () => { sideSize.classList.remove('on'); setSide(sideW, true); });
  sideSize.addEventListener('dblclick', () => setSide(SIDE.base, true));
  sideSize.addEventListener('keydown', (e) => {
    const w = { ArrowLeft: sideW - 8, ArrowRight: sideW + 8, Home: SIDE.min, End: SIDE.max }[e.key];
    if (w) { e.preventDefault(); setSide(w, true); }
  });
  setSide(store.get('mdedit.side'));

  // ---------- Pliki ----------
  const DOC = /\.(md|markdown|txt)$/i;
  const TYPES = [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }];
  const openFailed = (e) => failed(t('Nie udało się otworzyć pliku.'))(e), saveFailed = (e) => failed(t('Nie udało się zapisać pliku.'))(e);
  // Ścieżkę zna tylko program na komputer.
  async function pathOf(handle, file) {
    if (!window.desktop || !(handle instanceof FileSystemHandle)) return '';
    await handle.queryPermission({ mode: 'readwrite' }); // dopiero to pytanie zdradza ścieżkę procesowi głównemu
    const at = await ws.place(handle);
    return desktop.locate(at ? ws.about(at, file) : { name: handle.name, size: file.size, time: file.lastModified });
  }
  async function decode(file) {
    const buf = await file.arrayBuffer();
    let text, old = false;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1250').decode(buf); old = true; }
    if (text.includes('\0')) throw new Error(t('To nie wygląda na plik tekstowy.'));
    return { text, old, eol: text.includes('\r\n') ? '\r\n' : '\n', stamp: file.lastModified };
  }
  // Otwiera plik w karcie albo przechodzi do karty, w której już jest.
  async function load(file, handle, { at, preview: peek = false } = {}) {
    const path = await pathOf(handle, file), there = await tabs.find(handle, path);
    if (there) { tabs.activate(there); if (!peek) tabs.pin(there); await recheck(there); return there; }
    const { text, old, eol, stamp } = await decode(file);
    const b = tabs.open({ name: file.name, text, handle, eol, stamp, path, preview: peek, at: at || await ws.place(handle, path) });
    if (old) toast(t('Plik miał kodowanie Windows-1250. Zapis zmieni je na UTF-8.'), 9000);
    if (handle) recall(handle, file.name);
    if (!peek) focusDoc();
    return b;
  }
  const focusDoc = () => { if (app.dataset.view === 'read') paper.focus({ preventScroll: true }); else cm.focus(); };
  async function openFiles() {
    if (!window.showOpenFilePicker) { $('file').value = ''; $('file').click(); return; }
    for (const h of await showOpenFilePicker({ types: TYPES, multiple: true })) await load(await h.getFile(), h);
  }
  // Niezmieniona karta dostaje nową treść, gdy plik zmienił się na dysku. Zmieniona pyta dopiero przy zapisie.
  async function recheck(b) {
    if (!b.handle || b.dirty) return;
    try {
      const file = await b.handle.getFile();
      if (file.lastModified === b.stamp) return;
      const got = await decode(file);
      if (b.dirty || !tabs.list.includes(b)) return;
      b.stamp = got.stamp;
      if (b.cdoc.getValue() === got.text.replace(/\r\n?/g, '\n')) return;
      const top = preview.scrollTop, cur = b.cdoc.getCursor();
      b.cdoc.setValue(got.text); b.cdoc.setCursor(cur); b.eol = got.eol; b.saved = b.cdoc.getValue();
      if (b === doc) { render(); showState(); preview.scrollTop = top; } else tabs.touch(b);
    } catch { /* brak zgody albo pliku: karta zostaje, jak jest */ }
  }
  addEventListener('focus', () => tabs.list.forEach(recheck));

  // Ostatnio otwarte pliki
  let recent = [];
  async function recall(handle, name) {
    if (!(handle instanceof FileSystemHandle)) return;
    const rest = [];
    for (const r of recent) if (!await r.handle.isSameEntry(handle)) rest.push(r);
    recent = [{ handle, name }, ...rest].slice(0, 6);
    mdDb('readwrite', (s) => s.put(recent, 'recent')).catch(() => {});
  }
  async function reopen(r) {
    if (await r.handle.queryPermission({ mode: 'read' }) !== 'granted' && await r.handle.requestPermission({ mode: 'read' }) !== 'granted') return;
    await load(await r.handle.getFile(), r.handle);
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  let saving = false;
  async function save(b = doc, as = false) {
    if (saving) return;
    saving = true;
    try {
      if (b === doc) flush();
      let h = as ? null : b.handle;
      const fresh = !h, wanted = b.untitled ? safeName(b) + '.md' : b.name;
      if (!h && window.showSaveFilePicker) {
        const near = b.handle instanceof FileSystemHandle ? b.handle : ws.get().ok && ws.get().dir;
        h = await showSaveFilePicker({ suggestedName: wanted, types: TYPES, ...(near && { startIn: near }) });
      }
      const text = b.cdoc.getValue(), data = b.eol === '\n' ? text : text.replace(/\n/g, b.eol);
      if (h) {
        if (h instanceof FileSystemHandle && h.requestPermission && await h.queryPermission({ mode: 'readwrite' }) !== 'granted' && await h.requestPermission({ mode: 'readwrite' }) !== 'granted') return;
        const now = await h.getFile().catch(() => null);
        if (!fresh && now && b.stamp && now.lastModified !== b.stamp) {
          const got = await choose({ title: t('Plik „{0}” zmienił się na dysku', b.name), text: t('Inny program zapisał go po otwarciu. Którą wersję zostawić?'), buttons: [['mine', t('Moją z edytora')], ['disk', t('Tę z dysku')]] });
          if (!got) return;
          if (got.id === 'disk') { b.dirty = false; b.stamp = 0; await recheck(b); b.saved = b.cdoc.getValue(); if (b === doc) showState(); else tabs.touch(b); return; }
        }
        const w = await h.createWritable();
        await w.write(data); await w.close();
        const file = await h.getFile();
        Object.assign(b, { path: h.desk ? b.path : await pathOf(h, file), handle: h, name: h.name, untitled: false, stamp: file.lastModified, preview: false });
        if (fresh) { b.at = await ws.place(h, b.path); recall(h, h.name); if (b.at) await ws.refresh(); if (b === doc) ws.mark(b.at); }
      } else download(new Blob([data], { type: 'text/markdown' }), wanted);
      b.saved = text;
      if (b === doc) showState(); else tabs.touch(b);
      tabs.draw(); if (b === doc && fresh) images.opened();
    } finally { saving = false; }
  }
  async function saveAll() { for (const b of [...tabs.list]) if (b.dirty) await save(b); }
  $('file').addEventListener('change', async (e) => { try { for (const f of e.target.files) await load(f, null); } catch (x) { openFailed(x); } });
  $('newTab').addEventListener('click', () => shell.run('file.new'));
  const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); }, true);
  addEventListener('drop', async (e) => {
    if (!hasFile(e)) return;
    e.preventDefault(); e.stopPropagation();
    // Uchwyty trzeba pobrać od razu, bo po pierwszym await lista upuszczonych rzeczy jest już pusta.
    const got = [...e.dataTransfer.items].filter((i) => i.kind === 'file').map((i) => [i.getAsFile(), i.getAsFileSystemHandle?.().catch(() => null)]);
    try {
      let any = false;
      for (const [file, promise] of got) {
        const h = await promise;
        if (h?.kind === 'directory') { any = true; await ws.use({ dir: h, name: h.name, ok: await h.requestPermission({ mode: 'readwrite' }) === 'granted' }); shell.showPanel('files'); } else if (file && DOC.test(file.name)) { any = true; await load(file, h || null); }
      }
      if (!any) toast(t('Upuść plik .md, .markdown lub .txt albo folder.'));
    } catch (x) { openFailed(x); }
  }, true);

  // ---------- PDF i druk ----------
  async function pdf() {
    const b = $('pdf');
    if (b.disabled) return;
    b.disabled = true; $('pdfLabel').textContent = t('Tworzę PDF…');
    try {
      flush(); await diagrams.ready();
      const { blob, missing, emoji } = await markdownPdf(paper, safeName(), layout.outScale(), await fonts.forPdf($('darkPrint').checked));
      download(blob, safeName() + '.pdf');
      const notes = [];
      if (missing) notes.push(t('Pominięte obrazy: {0}.', missing));
      if (emoji) notes.push(t('Emoji mogą się nie wyświetlić.'));
      if (notes.length) toast(t('PDF gotowy. {0} Pełny wygląd da „Drukuj” i „Zapisz jako PDF”.', notes.join(' ')), 12000);
    } catch (e) { failed(t('Nie udało się utworzyć PDF.'))(e); }
    b.disabled = false; $('pdfLabel').textContent = 'PDF';
  }
  $('pdf').addEventListener('click', pdf);
  const printDoc = async () => { flush(); await diagrams.ready(); print(); };
  $('print').addEventListener('click', printDoc);
  // Na czas druku kartka dostaje motyw wydruku. Tło marginesów i kolor numerów stron da się ustawić tylko przez @page.
  const darkPrint = $('darkPrint'), pageStyle = document.head.appendChild(document.createElement('style'));
  let screenTheme = null;
  const setDark = (on) => { darkPrint.checked = on; store.set('mdedit.darkPrint', on ? '1' : '0'); shell.refresh(); };
  darkPrint.checked = store.get('mdedit.darkPrint') === '1';
  darkPrint.addEventListener('change', () => setDark(darkPrint.checked));
  let printLinks = [];
  addEventListener('beforeprint', () => {
    flush();
    // Linki do sekcji muszą działać także w PDF z okna drukowania.
    if (!printLinks.length) for (const a of paper.querySelectorAll('a[href^="#"]')) { const href = a.getAttribute('href'); if (href.length > 1) { printLinks.push([a, href]); a.setAttribute('href', '#md-' + href.slice(1)); } }
    document.title = safeName();
    screenTheme ??= sheet.dataset.theme || '';
    sheet.dataset.theme = root.dataset.print = darkPrint.checked ? 'dark' : 'light';
    const css = getComputedStyle(sheet);
    pageStyle.textContent = darkPrint.checked ? `@page{background:${css.getPropertyValue('--p-bg')};@bottom-center{color:${css.getPropertyValue('--p-2')}}}` : '';
  });
  addEventListener('afterprint', () => {
    for (const [a, href] of printLinks) a.setAttribute('href', href);
    printLinks = [];
    if (screenTheme !== null) sheet.dataset.theme = screenTheme;
    screenTheme = null; delete root.dataset.print; pageStyle.textContent = '';
    showState();
  });

  // ---------- O programie ----------
  const about = $('aboutDlg'), built = new Date(window.APP_BUILT || NaN);
  $('aboutVersion').textContent = window.APP_VERSION || '';
  const showBuilt = () => { $('aboutBuilt').textContent = isNaN(built) ? t('brak danych') : built.toLocaleString(locale(), { dateStyle: 'long', timeStyle: 'short' }); };
  showBuilt(); onLang(showBuilt);
  $('about').addEventListener('click', () => about.showModal());
  about.addEventListener('click', (e) => { if (e.target === about) about.close(); });

  // ---------- Polecenia ----------
  const inCode = () => app.dataset.view === 'edit' || (app.dataset.view === 'split' && active === 'code');
  const format = (cmd) => { if (inCode()) { driver = 'editor'; code.run(cmd); cm.focus(); } else { driver = 'preview'; visual.run(cmd); } };
  async function paste(plain = false) {
    try {
      if (inCode()) { cm.replaceSelection(await navigator.clipboard.readText()); cm.focus(); return; }
      const data = new DataTransfer();
      if (plain) data.setData('text/plain', await navigator.clipboard.readText());
      else for (const it of await navigator.clipboard.read()) for (const type of ['text/html', 'text/plain']) if (it.types.includes(type)) data.setData(type, await (await it.getType(type)).text());
      paper.focus({ preventScroll: true });
      (getSelection().anchorNode?.parentElement || paper).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    } catch { toast(t('Przeglądarka nie pozwala wkleić z menu. Użyj Ctrl+V.')); }
  }
  // ---------- Wstawianie gotowych fragmentów ----------
  // Numer fragmentu, w którym stoi kursor. -1 to początek dokumentu.
  let spot = null; // ostatnio wstawiony fragment: dopóki kursor się nie ruszy, następny trafia pod niego
  // Pole szukania w panelu zabiera zaznaczenie, więc pamiętamy ostatni fragment, w którym stał kursor.
  let last = null;
  document.addEventListener('selectionchange', () => {
    let n = getSelection().anchorNode;
    if (!n || n === paper || !paper.contains(n)) return;
    while (n.parentNode !== paper) n = n.parentNode;
    last = { doc, el: n, i: [...paper.children].indexOf(n) };
  });
  function here() {
    if (inCode()) { flush(); const l = cm.getCursor().line; return shown.findLastIndex((x) => x.line <= l); }
    syncVisual();
    const s = getSelection();
    let n = s.anchorNode;
    if (spot?.el.isConnected && spot.node === n && spot.at === s.anchorOffset) n = spot.el;
    if (!n || n === paper || !paper.contains(n)) {
      if (last?.doc !== doc) return shown.length - 1;
      if (last.el.parentNode !== paper) return Math.min(last.i, shown.length - 1);
      n = last.el;
    }
    while (n.parentNode !== paper) n = n.parentNode;
    for (; n; n = n.previousElementSibling) { const k = shown.findIndex((x) => x.el === n); if (k >= 0) return k; }
    return -1;
  }
  // Wstawia markdown pod fragment o numerze `i` i zwraca nowe fragmenty.
  function put(i, text) {
    let from = 0;
    if (!cm.getValue().trim()) cm.replaceRange(text + '\n', { line: 0, ch: 0 }, { line: cm.lastLine(), ch: cm.getLine(cm.lastLine()).length });
    else if (i < 0) cm.replaceRange(text + '\n\n', { line: 0, ch: 0 });
    else {
      const line = shown[i].line + shown[i].body.split('\n').length - 1, end = { line, ch: cm.getLine(line).length };
      cm.replaceRange(`\n\n${text}${cm.getLine(line + 1)?.trim() ? '\n' : ''}`, end); from = line + 2;
    }
    refresh();
    const end = from + text.split('\n').length - 1, made = shown.filter((x) => x.line >= from && x.line <= end);
    if (inCode()) { cm.setCursor({ line: end, ch: cm.getLine(end).length }); cm.scrollIntoView({ from: { line: from, ch: 0 }, to: { line: end, ch: 0 } }, 60); cm.focus(); } else if (made.length) {
      const el = made[made.length - 1].el;
      paper.focus({ preventScroll: true });
      if (el.contentEditable !== 'false') { const r = document.createRange(); r.selectNodeContents(el.lastElementChild || el); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); }
      spot = { el, node: getSelection().anchorNode, at: getSelection().anchorOffset };
      driver = 'none'; el.scrollIntoView({ block: 'nearest' }); made[0].el.scrollIntoView({ block: 'nearest' });
    }
    if (app.dataset.view !== 'edit') for (const { el } of made) { el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 1500); }
    return made;
  }
  const levelOf = (b) => { const h = b.el.firstElementChild; return /^H[1-6]$/.test(h?.tagName) ? +h.tagName[1] : 9; };
  function insertRecipe(text, where) {
    if (where === 'new' && cm.getValue().trim()) { tabs.open({}); put(-1, text); return; }
    let i = where === 'top' ? -1 : here();
    // Sekcja z nagłówkiem nie rozcina innej sekcji, tylko staje za nią.
    const level = where ? 0 : (text.match(/^(#{1,6})\s/) || [])[1]?.length;
    if (level) while (i + 1 < shown.length && levelOf(shown[i + 1]) > Math.max(level, 2)) i++;
    put(i, text);
    if (shell.narrow.matches) shell.setPanel('');
  }
  // Spis treści z nagłówków. Drugie użycie odświeża ten, który już jest.
  function insertToc(title) {
    flush();
    const names = Object.values(RECIPES).map((x) => x.toc), all = [...headings()].map((h) => ({ level: +h.tagName[1], text: h.textContent.trim(), id: h.id.slice(3) })).filter((h) => h.text && !names.includes(h.text));
    const list = (all.filter((h) => h.level === 1).length === 1 ? all.filter((h) => h.level > 1) : all).filter((h) => h.level < 4);
    if (!list.length) { toast(t('Najpierw dodaj nagłówki. Spis treści powstanie z nich.')); return; }
    const min = Math.min(...list.map((h) => h.level));
    let depth = 0;
    const body = list.map((h) => { depth = Math.min(depth + 1, h.level - min); return `${'  '.repeat(depth)}- [${h.text.replace(/[[\]\\*_`<]/g, '\\$&')}](#${h.id})`; }).join('\n');
    const k = shown.findIndex((x) => levelOf(x) < 9 && names.includes(x.el.textContent.trim())), old = shown[k + 1];
    if (k >= 0 && old && old.body.split('\n').every((l) => /^\s*[-*+] \[.*\]\(#.*\)\s*$/.test(l))) {
      const last = old.line + old.body.split('\n').length - 1;
      cm.replaceRange(body, { line: old.line, ch: 0 }, { line: last, ch: cm.getLine(last).length }); refresh();
      toast(t('Odświeżono spis treści.'), 3000); return;
    }
    const first = shown.findIndex((x) => levelOf(x) === 2);
    put(first >= 0 ? first - 1 : here(), `## ${title}\n\n${body}`);
  }
  // Źródło zaznaczenia: w dokumencie całe fragmenty, których dotyka.
  function pickedSource() {
    if (inCode()) return cm.getSelection();
    syncVisual();
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed || !paper.contains(s.anchorNode)) return '';
    const r = s.getRangeAt(0);
    return shown.filter((b) => r.intersectsNode(b.el) && !(r.endOffset === 0 && b.el.contains(r.endContainer) && !b.el.contains(r.startContainer))).map((b) => b.body).join('\n\n');
  }
  // Nowy diagram trafia pod bieżący fragment.
  async function addDiagram() {
    const i = here(), was = doc, got = await diagramEditor.open();
    if (!got || doc !== was) return;
    const [made] = put(Math.min(i, shown.length - 1), '```mermaid\n' + got.code + '\n```');
    if (made && got.source) editSource(made.el);
  }
  const clip = (what) => () => { if (inCode()) cm.focus(); document.execCommand(what); };
  const guide = (name) => () => tabs.open({ name: name === 'welcome' ? t('Witaj') : name === 'syntax' ? t('Składnia markdown') : t('Skróty klawiszowe'), untitled: true, preview: true, text: name === 'keys' ? keyGuide() : DOCS[name][lang()] });
  const view = (v) => ({ radio: true, on: () => app.dataset.view === v, run: () => setView(v, true) });
  const pick = (id) => () => $(id).click();
  const style = (cmd) => ({ on: () => !inCode() && visual.has(cmd), run: () => format(cmd) });
  let keepWindow = true; // program na komputer: stan trzyma desktop/main.js, bo potrzebuje go przed otwarciem strony
  const commands = {
    'file.new': { label: 'Nowy plik', key: 'Ctrl+N', desk: true, run: () => { tabs.open({}); focusDoc(); } },
    'file.open': { label: 'Otwórz plik…', key: 'Ctrl+O', run: () => openFiles().catch(openFailed) },
    'folder.open': { label: 'Otwórz folder…', key: 'Ctrl+Shift+O', run: () => ws.pick().then(() => shell.showPanel('files')).catch((e) => failed(t('Nie udało się otworzyć folderu.'))(e)) },
    'file.save': { label: 'Zapisz', key: 'Ctrl+S', run: () => save().catch(saveFailed) },
    'file.saveAs': { label: 'Zapisz jako…', key: 'Ctrl+Shift+S', run: () => save(doc, true).catch(saveFailed) },
    'file.saveAll': { label: 'Zapisz wszystkie', off: () => !tabs.list.some((b) => b.dirty), run: () => saveAll().catch(saveFailed) },
    'file.pdf': { label: 'Pobierz PDF', run: pdf },
    'file.print': { label: 'Drukuj…', key: 'Ctrl+P', run: printDoc },
    'tab.close': { label: 'Zamknij kartę', key: 'Ctrl+W', desk: true, run: () => tabs.close().catch(saveFailed) },
    'folder.close': { label: 'Zamknij folder', off: () => !ws.get().name, run: () => ws.use({}) },
    'tab.next': { label: 'Następna karta', key: 'Ctrl+Tab', alt: 'Ctrl+PageDown', desk: true, run: () => tabs.step(1) },
    'tab.prev': { label: 'Poprzednia karta', key: 'Ctrl+Shift+Tab', alt: 'Ctrl+PageUp', desk: true, run: () => tabs.step(-1) },
    'edit.undo': { label: 'Cofnij', key: 'Ctrl+Z', local: true, run: () => { if (inCode()) { cm.undo(); cm.focus(); } else undo(-1); } },
    'edit.redo': { label: 'Ponów', key: 'Ctrl+Y', local: true, run: () => { if (inCode()) { cm.redo(); cm.focus(); } else undo(1); } },
    'edit.cut': { label: 'Wytnij', key: 'Ctrl+X', local: true, run: clip('cut') },
    'edit.copy': { label: 'Kopiuj', key: 'Ctrl+C', local: true, run: clip('copy') },
    'edit.paste': { label: 'Wklej', key: 'Ctrl+V', local: true, run: () => paste() },
    'edit.plain': { label: 'Wklej bez formatowania', key: 'Ctrl+Shift+V', local: true, run: () => paste(true) },
    'edit.all': { label: 'Zaznacz wszystko', key: 'Ctrl+A', local: true, run: () => { if (inCode()) { cm.execCommand('selectAll'); cm.focus(); } else { paper.focus({ preventScroll: true }); document.execCommand('selectAll'); } } },
    'edit.find': { label: 'Znajdź', key: 'Ctrl+F', run: () => { if (inCode()) { cm.focus(); cm.execCommand('findPersistent'); } else find.open(); } },
    'edit.replace': { label: 'Znajdź i zamień', key: 'Ctrl+H', run: () => { if (inCode()) { cm.focus(); cm.execCommand('replace'); } else find.open(true); } },
    'search.files': { label: 'Szukaj w plikach', key: 'Ctrl+Shift+F', run: () => { const s = getSelection().toString().trim(); shell.showPanel('search'); search.show(s.includes('\n') ? '' : s); } },
    'format.bold': { label: 'Pogrubienie', key: 'Ctrl+B', local: true, ...style('bold') },
    'format.italic': { label: 'Kursywa', key: 'Ctrl+I', local: true, ...style('italic') },
    'format.strike': { label: 'Przekreślenie', ...style('strike') },
    'format.code': { label: 'Kod w tekście', key: 'Ctrl+E', local: true, ...style('code') },
    'format.h1': { label: 'Nagłówek 1', ...style('h1') },
    'format.h2': { label: 'Nagłówek 2', ...style('h2') },
    'format.h3': { label: 'Nagłówek 3', ...style('h3') },
    'format.ul': { label: 'Lista punktowana', ...style('ul') },
    'format.ol': { label: 'Lista numerowana', ...style('ol') },
    'format.task': { label: 'Lista zadań', ...style('task') },
    'format.quote': { label: 'Cytat', ...style('quote') },
    'table.rowAdd': { label: 'Dodaj wiersz poniżej', off: () => inCode() || !visual.inTable(), run: () => format('rowAdd') },
    'table.colAdd': { label: 'Dodaj kolumnę po prawej', off: () => inCode() || !visual.inTable(), run: () => format('colAdd') },
    'table.rowDel': { label: 'Usuń wiersz', off: () => inCode() || !visual.inTable(), run: () => format('rowDel') },
    'table.colDel': { label: 'Usuń kolumnę', off: () => inCode() || !visual.inTable(), run: () => format('colDel') },
    'insert.link': { label: 'Link…', key: 'Ctrl+K', local: true, run: () => format('link') },
    'insert.image': { label: 'Obraz…', run: () => format('image') },
    'insert.table': { label: 'Tabela', run: () => format('table') },
    'insert.block': { label: 'Blok kodu', run: () => format('block') },
    'insert.diagram': { label: 'Diagram…', run: addDiagram },
    'recipe.save': { label: 'Zapisz jako przepis…', run: () => recipes.save() },
    'insert.break': { label: 'Nowa strona', run: () => format('break') },
    'view.code': { label: 'Kod', key: 'Ctrl+1', desk: true, ...view('edit') },
    'view.split': { label: 'Obok siebie', key: 'Ctrl+2', desk: true, ...view('split') },
    'view.doc': { label: 'Dokument', key: 'Ctrl+3', desk: true, ...view('read') },
    'panel.files': { label: 'Pliki', key: 'Ctrl+Shift+E', run: () => { shell.showPanel('files'); $('tree').querySelector('[tabindex="0"]')?.focus(); } },
    'panel.toc': { label: 'Spis treści', run: () => shell.showPanel('toc') },
    'panel.recipes': { label: 'Przepisy', run: () => { shell.showPanel('recipes'); recipes.focus(); } },
    'panel.toggle': { label: 'Panel boczny', on: () => !!app.dataset.panel, run: () => shell.togglePanel() },
    'view.flow': { label: 'Bez przerw', radio: true, off: () => !layout.canPage, on: () => layout.flow() !== 'pages', run: () => layout.pickFlow('flow') },
    'view.pages': { label: 'Strony A4', radio: true, off: () => !layout.canPage, on: () => layout.flow() === 'pages', run: () => layout.pickFlow('pages') },
    'zoom.in': { label: 'Powiększ', key: 'Ctrl+=', desk: true, run: () => layout.zoomBy(1) },
    'zoom.out': { label: 'Pomniejsz', key: 'Ctrl+-', desk: true, run: () => layout.zoomBy(-1) },
    'zoom.reset': { label: 'Powiększenie 100%', key: 'Ctrl+0', desk: true, run: () => layout.setZoom(100) },
    'theme.light': { label: 'Jasny', find: 'Motyw aplikacji: jasny', radio: true, on: () => root.dataset.theme !== 'dark', run: () => setTheme('light') },
    'theme.dark': { label: 'Ciemny', find: 'Motyw aplikacji: ciemny', radio: true, on: () => root.dataset.theme === 'dark', run: () => setTheme('dark') },
    'paper.auto': { label: 'Jak aplikacja', find: 'Motyw dokumentu: jak aplikacja', radio: true, on: () => paperMode === 'auto', run: () => setPaper('auto') },
    'paper.light': { label: 'Jasny', find: 'Motyw dokumentu: jasny', radio: true, on: () => paperMode === 'light', run: () => setPaper('light') },
    'paper.dark': { label: 'Ciemny', find: 'Motyw dokumentu: ciemny', radio: true, on: () => paperMode === 'dark', run: () => setPaper('dark') },
    'doc.fonts': { label: 'Czcionki i kolory…', run: pick('fontNow') },
    'doc.size': { label: 'Skala treści…', run: pick('sizeNow') },
    'doc.dark': { label: 'Drukuj/zapisz PDF z ciemnym tłem', on: () => darkPrint.checked, run: () => setDark(!darkPrint.checked) },
    'tree.all': { label: 'Pokazuj wszystkie pliki folderu', on: () => ws.showAll, run: () => { ws.setShowAll(!ws.showAll); shell.refresh(); } },
    'lang.pl': { label: 'Polski', radio: true, on: () => lang() === 'pl', run: () => setLang('pl') },
    'lang.en': { label: 'English', radio: true, on: () => lang() === 'en', run: () => setLang('en') },
    ...(window.desktop && { 'window.keep': { label: 'Zapamiętuj położenie okna', on: () => keepWindow, run: async () => { keepWindow = await desktop.keep(!keepWindow); shell.refresh(); } } }),
    settings: { label: 'Wszystkie ustawienia', run: () => shell.showPanel('settings') },
    palette: { label: 'Wszystkie polecenia…', key: 'Ctrl+Shift+P', alt: 'F1', hidden: true, run: () => shell.openPalette('>') },
    'help.keys': { label: 'Skróty klawiszowe', run: guide('keys') },
    'help.syntax': { label: 'Składnia markdown', run: guide('syntax') },
    'help.welcome': { label: 'Dokument powitalny', run: guide('welcome') },
    'help.about': { label: 'O programie', run: () => about.showModal() },
  };
  const settings = [{ get head() { return t('Język'); } }, 'lang.pl', 'lang.en', { get head() { return t('Motyw aplikacji'); } }, 'theme.light', 'theme.dark', { get head() { return t('Motyw dokumentu na ekranie'); } }, 'paper.auto', 'paper.light', 'paper.dark'];
  const winSettings = window.desktop ? ['window.keep'] : [];
  const docSettings = ['doc.fonts', 'doc.size', 'doc.dark'];
  const menus = [
    { label: 'Plik', items: () => ['file.new', 'file.open', 'folder.open', ...(recent.length ? ['-', { head: t('Ostatnio otwarte') }, ...recent.slice(0, 5).map((r) => ({ label: r.name, run: () => reopen(r).catch(openFailed) }))] : []), '-', 'file.save', 'file.saveAs', 'file.saveAll', '-', 'file.pdf', 'file.print', '-', 'tab.close', 'folder.close'] },
    { label: 'Edycja', items: () => ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.plain', 'edit.all', '-', 'edit.find', 'edit.replace', 'search.files', '-', { head: t('Wstaw') }, 'insert.link', 'insert.image', 'insert.table', 'insert.block', 'insert.diagram', 'insert.break', '-', 'panel.recipes', 'recipe.save'] },
    { label: 'Widok', items: () => ['view.code', 'view.split', 'view.doc', '-', 'panel.files', 'panel.toc', 'panel.recipes', 'panel.toggle', '-', 'view.flow', 'view.pages', '-', 'zoom.in', 'zoom.out', 'zoom.reset', '-', 'tab.next', 'tab.prev'] },
    { label: 'Ustawienia', items: () => [...settings, '-', ...docSettings, '-', ...winSettings, 'settings'] },
    { label: 'Pomoc', items: () => ['palette', '-', 'help.keys', 'help.syntax', 'help.welcome', '-', 'help.about'] },
  ];
  function keyGuide() {
    const rows = Object.entries(commands).filter(([, c]) => shell.keyOf(c)).map(([, c]) => `| ${t(c.label).replace('…', '')} | ${shell.showKey(shell.keyOf(c))} |`);
    const more = [['Menu', 'F10'], ['Menu w miejscu kursora', 'Shift+F10']].map(([a, k]) => `| ${t(a)} | ${shell.showKey(k)} |`);
    return `# ${t('Skróty klawiszowe')}\n\n| ${t('Działanie')} | ${t('Skrót')} |\n| --- | --- |\n${[...more, ...rows].join('\n')}\n`;
  }

  // Pliki i nagłówki dla wyszukiwarki w belce
  const paths = (n) => n.at.slice(0, -1).join('/');
  const openNode = async (n) => { try { await load(await ws.getFile(n), n.handle || null, { at: n.at }); } catch (e) { openFailed(e); } };
  const shell = createShell({
    app, commands, menus, store, onpanel: () => { cm.refresh(); anchors = null; markToc(); },
    sources: {
      settings: [...settings, { get head() { return t('Dokument'); } }, ...docSettings, { get head() { return t('Pliki'); } }, 'tree.all', ...(winSettings.length ? [{ get head() { return t('Okno'); } }, ...winSettings] : [])],
      async find() {
        const here = tabs.list.map((b) => ({ label: b.name, note: b === doc ? t('otwarta karta') : b.at ? b.at.slice(0, -1).join('/') : t('karta'), run: () => { tabs.activate(b); focusDoc(); } }));
        const open = new Set(tabs.list.filter((b) => b.at).map((b) => b.at.join('/')));
        const files = (await ws.texts()).filter((n) => !open.has(n.at.join('/'))).map((n) => ({ label: n.name, note: paths(n), run: () => openNode(n) }));
        const heads = [...headings()].filter((h) => h.textContent.trim()).map((h) => ({ label: h.textContent.trim(), note: t('nagłówek'), icon: 'i-toc', run: () => goTo(h) }));
        return [[...here, ...files], heads];
      },
      text: (q) => { shell.showPanel('search'); search.show(q); },
    },
  });

  // ---------- Karty, folder i wyszukiwanie ----------
  const tabs = createTabs({ cm, bar: $('tabs'), menu: (items, at) => shell.openMenu(items, at), leave, enter, saveTab: (b) => save(b).catch(saveFailed), changed: () => shell.refresh() });
  const ws = createWorkspace({
    store, open: load, menu: (items, at) => shell.openMenu(items, at),
    async changed() {
      for (const b of tabs.list) { b.at = await ws.place(b.handle, b.path); tabs.persist(b); }
      if (doc) { images.opened(); ws.mark(doc.at); }
      shell.refresh();
    },
    // Ścieżka obrazu liczy się od folderu, w którym leży dokument.
    insertImage(at) {
      const base = doc.at ? doc.at.slice(0, -1) : [];
      let n = 0;
      while (n < base.length && n < at.length - 1 && base[n] === at[n]) n++;
      const url = '../'.repeat(base.length - n) + at.slice(n).join('/').replace(/[%?#]/g, encodeURIComponent), text = at[at.length - 1].replace(/\.[^.]+$/, '');
      if (inCode()) { cm.replaceSelection(`![${text.replace(/[[\]\\]/g, '\\$&')}](${toMarkdown.dest(url)})`); cm.focus(); } else visual.insertImage(url, text);
    },
    async moved(n, to) {
      const b = tabs.list.find((x) => x.at?.join('/') === n.at.join('/'));
      if (!b) return;
      Object.assign(b, { handle: to.handle, name: to.name, at: to.at, stamp: to.file.lastModified, path: await pathOf(to.handle, to.file) });
      if (b === doc) { showState(); ws.mark(b.at); } else tabs.touch(b);
      tabs.draw();
    },
    async removed(n) {
      const b = tabs.list.find((x) => x.at?.join('/') === n.at.join('/'));
      if (!b) return;
      // Treść usuniętego pliku zostaje w karcie jako niezapisana.
      Object.assign(b, { handle: null, at: null, path: '', saved: null });
      if (b === doc) showState(); else tabs.touch(b);
    },
  });
  const recipes = createRecipes({ store, menu: (items, at) => shell.openMenu(items, at), insert: insertRecipe, tocOf: insertToc, picked: pickedSource });
  // Warianty fragmentu wskazanego w kodzie (pos) albo w dokumencie (el).
  function variants({ pos, el }) {
    if (pos) flush(); else syncVisual();
    const b = pos ? shown.find((x) => pos.line >= x.line && pos.line < x.line + x.body.split('\n').length) : shown.find((x) => x.el.contains(el));
    if (!b) return [];
    const { body, line } = b, was = doc;
    let row = 0, col = -1;
    if (pos) {
      row = pos.line - line;
      const left = cm.getLine(pos.line).slice(0, pos.ch).replace(/\\\|/g, '');
      col = Math.max(0, left.split('|').length - 1 - (/^\s*\|/.test(cm.getLine(pos.line)) ? 1 : 0));
    } else {
      const li = el.closest('li'), all = [...b.el.querySelectorAll('li')];
      if (all.length) row = variantsOf.itemRow(body, li ? all.indexOf(li) : 0, all.length);
      col = el.closest('td,th')?.cellIndex ?? -1;
    }
    const pick = (o) => () => {
      const last = line + body.split('\n').length - 1, end = { line: last, ch: cm.getLine(last)?.length ?? 0 };
      if (o.on || doc !== was || cm.getRange({ line, ch: 0 }, end) !== body) return;
      const { text, shift = 0, apart } = o.make(), cur = cm.getCursor(), len = cm.getLine(cur.line).length, s = getSelection();
      let off = -1;
      if (!pos && s.rangeCount && b.el.contains(s.focusNode)) { const r = document.createRange(); r.selectNodeContents(b.el); r.setEnd(s.focusNode, s.focusOffset); off = r.toString().length; }
      const before = apart && line && cm.getLine(line - 1).trim() ? '\n' : '', after = apart && cm.getLine(last + 1)?.trim() ? '\n' : '';
      cm.replaceRange(before + text + after, { line, ch: 0 }, end); refresh();
      const at = line + before.length;
      if (pos) {
        const to = Math.max(at, cur.line + shift + before.length);
        cm.setCursor({ line: to, ch: Math.max(0, cur.ch + (cm.getLine(to)?.length ?? 0) - len) }); cm.focus(); return;
      }
      const made = shown.find((x) => x.line === at)?.el;
      if (!made || made.contentEditable === 'false') return;
      paper.focus({ preventScroll: true });
      const walk = document.createTreeWalker(made, NodeFilter.SHOW_TEXT);
      let n = null;
      while (off >= 0 && walk.nextNode()) { n = walk.currentNode; if (off <= n.length) break; off -= n.length; }
      if (n) s.collapse(n, Math.min(off, n.length)); else s.collapse(made.firstElementChild || made, 0);
    };
    return variantsOf(body, { row, col }).map((g) => ({ label: g.label, options: g.options.map((o) => ({ label: o.label, on: o.on, run: pick(o) })) }));
  }
  createContext({ variants, cm, paper, menu: (items, at) => shell.openMenu(items, at), visual, editLocked, source: (el) => { flush(); return shown.find((x) => x.el === el)?.body || ''; } });
  const find = createFind({ paper, preview, sync: syncVisual });
  const search = createSearch({
    ws, tabs,
    async go(g, hit, q) {
      if (g.tab && tabs.list.includes(g.tab)) tabs.activate(g.tab); else if (g.node) { try { await load(await ws.getFile(g.node), g.node.handle || null, { at: g.node.at, preview: true }); } catch (e) { openFailed(e); return; } }
      if (app.dataset.view !== 'read') {
        const from = { line: hit.line, ch: hit.ch };
        driver = 'editor'; cm.setSelection(from, { line: hit.line, ch: hit.ch + q.length }); cm.scrollIntoView(from, 120);
      }
      if (app.dataset.view === 'read') { const b = shown.findLast((x) => x.line <= hit.line); if (b) { driver = 'none'; preview.scrollTop += b.el.getBoundingClientRect().top - preview.getBoundingClientRect().top - 60; } find.open(false, q); }
    },
  });

  // ---------- Start ----------
  showLang(); showTheme();
  const panel = store.get('mdedit.panel');
  shell.setPanel(shell.narrow.matches ? '' : panel ?? 'toc', false);
  const saved = store.get('mdedit.lastView');
  setView(['edit', 'split', 'read'].includes(saved) ? saved : 'read');
  // Plik z systemu (dwuklik w programie na komputer). Obiekt udaje uchwyt pliku z przeglądarki.
  const systemFile = ({ desk, name }) => ({
    name, desk,
    getFile: async () => { const { data, time } = await desktop.read(desk); return new File([data], name, { lastModified: time }); },
    createWritable: async () => { let data = ''; return { write: async (d) => { data = d; }, close: () => desktop.write(desk, data) }; },
    near: async (path) => { const { data, time, name: n } = await desktop.near(desk, path); return new File([data], n, { lastModified: time }); },
  });
  window.desktop?.keep().then((on) => { keepWindow = on; shell.refresh(); });
  (async () => {
    await ws.restore();
    const back = await tabs.restore(systemFile);
    if (!back) {
      // Wersja z jednym dokumentem trzymała kopię w localStorage.
      let old = null;
      try { old = JSON.parse(store.get('mdedit.draft')); } catch { /* uszkodzona kopia */ }
      if (typeof old?.text === 'string' && old.dirty) tabs.open({ name: (old.name || t('Bez nazwy')) + '.md', text: old.text, dirty: true, eol: old.eol || '\n' });
      else tabs.open({ name: t('Witaj'), untitled: true, preview: true, text: DOCS.welcome[lang()] });
    }
    try { localStorage.removeItem('mdedit.draft'); } catch { /* bez pamięci */ }
    for (const b of tabs.list) { b.at = await ws.place(b.handle, b.path); recheck(b); }
    images.opened(); ws.mark(doc.at); tabs.draw();
    recent = await mdDb('readonly', (s) => s.get('recent')).catch(() => null) || [];
    window.desktop?.onOpen(async ({ id, name, path }) => {
      try { const h = systemFile({ desk: id, name }), there = await tabs.find(h, path); if (there) { tabs.activate(there); return; } const b = await load(await h.getFile(), h); b.path = path; b.at = await ws.place(h, path); tabs.persist(b); images.opened(); ws.mark(b.at); } catch (e) { openFailed(e); }
    });
    window.desktop?.onBlocked(() => toast(t('System chroni ten folder. Wybierz inny.'), 9000));
    window.desktop?.onMenu((id) => shell.run(id));
    window.mdApp = { tabs, ws, shell, run: shell.run }; // do testów
    root.dataset.ready = '1';
  })();
})();
