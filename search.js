// Szukanie: tekst w plikach folderu (panel boczny) i w otwartym dokumencie (pasek nad kartką).
'use strict';
window.createSearch = ({ ws, tabs, go }) => {
  const $ = (id) => document.getElementById(id), input = $('grep'), out = $('grepList'), info = $('grepInfo');
  const MAX = 500;
  let turn = 0, timer = 0;
  const cache = new Map(); // położenie -> { stamp, text }
  async function textOf(n) {
    const f = await ws.getFile(n), k = n.at.join('/'), old = cache.get(k);
    if (old?.stamp === f.lastModified) return old.text;
    const text = f.size > 5e6 ? '' : await f.text();
    cache.set(k, { stamp: f.lastModified, text });
    return text;
  }
  async function run() {
    const my = ++turn, q = input.value;
    if (q.trim().length < 2) { out.replaceChildren(); info.textContent = ws.get().ok ? t('Wpisz co najmniej 2 znaki.') : t('Szukam w otwartych kartach. Otwórz folder, żeby szukać we wszystkich jego plikach.'); return; }
    info.textContent = t('Szukam…');
    const open = new Map(tabs.list.filter((b) => b.at).map((b) => [b.at.join('/'), b]));
    const from = [...tabs.list.filter((b) => !b.at).map((b) => ({ tab: b, name: b.name })), ...(await ws.texts()).map((n) => ({ node: n, name: n.name, tab: open.get(n.at.join('/')) }))];
    const low = q.toLocaleLowerCase(locale()), groups = [];
    let total = 0;
    for (const f of from) {
      if (my !== turn) return;
      if (total >= MAX) break;
      let text;
      try { text = f.tab ? f.tab.cdoc.getValue() : await textOf(f.node); } catch { continue; }
      const hits = [];
      if (text.toLocaleLowerCase(locale()).includes(low)) {
        text.split('\n').forEach((l, line) => { const i = l.toLocaleLowerCase(locale()).indexOf(low); if (i >= 0 && total < MAX) { hits.push({ line, ch: i, text: l }); total++; } });
      }
      if (hits.length) groups.push({ ...f, hits });
    }
    if (my !== turn) return;
    info.textContent = total ? `${count(total, 'trafienie', 'trafienia', 'trafień')}, ${count(groups.length, 'plik', 'pliki', 'plików')}${total >= MAX ? `. ${t('To nie wszystko, wpisz dłuższy tekst.')}` : ''}` : t('Nic nie znaleziono.');
    out.replaceChildren(...groups.map((g) => {
      const box = document.createElement('div'), head = document.createElement('h3'), dir = document.createElement('small');
      head.textContent = g.name; dir.textContent = g.node?.at.slice(0, -1).join('/') || ''; head.append(' ', dir);
      box.append(head, ...g.hits.map((h) => {
        const b = document.createElement('button'), m = document.createElement('mark'), cut = Math.max(0, h.ch - 18);
        b.type = 'button'; b.title = h.text.trim().slice(0, 300);
        m.textContent = h.text.slice(h.ch, h.ch + q.length);
        b.append((cut ? '…' : '') + h.text.slice(cut, h.ch).trimStart(), m, h.text.slice(h.ch + q.length, h.ch + q.length + 120));
        b.addEventListener('click', () => go(g, h, q));
        return b;
      }));
      return box;
    }));
  }
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); if (e.key === 'ArrowDown') { e.preventDefault(); out.querySelector('button')?.focus(); } });
  out.addEventListener('keydown', (e) => {
    const all = [...out.querySelectorAll('button')], i = all.indexOf(e.target), d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); (all[i + d] || input).focus(); }
  });
  onLang(run); run();
  return { run, show(q) { if (q) input.value = q; input.focus(); input.select(); run(); } };
};

// Szukanie i zamiana w dokumencie. Trafienia podświetla CSS Custom Highlight, więc treść się nie zmienia.
window.createFind = ({ paper, preview, sync }) => {
  const $ = (id) => document.getElementById(id), bar = $('find'), input = $('findText'), other = $('findNew'), info = $('findInfo');
  const can = !!window.Highlight && !!CSS.highlights;
  let hits = [], now = -1;
  const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,.blk';
  function collect(q) {
    const found = [], low = q.toLocaleLowerCase(locale()), walk = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
    let parts = [], text = '', home = null;
    const flush = () => {
      const l = text.toLocaleLowerCase(locale());
      const spot = (i, end) => { let k = 0; while (k < parts.length - 1 && (end ? i > parts[k].from + parts[k].node.length : i >= parts[k].from + parts[k].node.length)) k++; return [parts[k].node, i - parts[k].from]; };
      if (l.length === text.length) for (let i = l.indexOf(low); i >= 0; i = l.indexOf(low, i + low.length)) { const r = document.createRange(); r.setStart(...spot(i, false)); r.setEnd(...spot(i + low.length, true)); found.push(r); }
      parts = []; text = '';
    };
    while (walk.nextNode()) {
      const n = walk.currentNode, b = n.parentElement.closest(BLOCK);
      if (b !== home) { flush(); home = b; }
      parts.push({ node: n, from: text.length }); text += n.data;
    }
    flush();
    return found;
  }
  function paint() {
    if (!can) return;
    CSS.highlights.delete('md-find'); CSS.highlights.delete('md-find-now');
    if (bar.hidden || !hits.length) return;
    CSS.highlights.set('md-find', new Highlight(...hits));
    if (hits[now]) { const h = new Highlight(hits[now]); h.priority = 1; CSS.highlights.set('md-find-now', h); }
  }
  function refresh() {
    if (bar.hidden) return;
    hits = input.value ? collect(input.value) : [];
    now = Math.min(Math.max(now, hits.length ? 0 : -1), hits.length - 1);
    info.textContent = !input.value ? '' : hits.length ? t('{0} z {1}', now + 1, hits.length) : t('Brak');
    paint();
  }
  function step(d) {
    refresh();
    if (!hits.length) return;
    now = (now + d + hits.length) % hits.length; refresh(); reveal();
  }
  function reveal() {
    const r = hits[now]?.getBoundingClientRect(), p = preview.getBoundingClientRect();
    if (r && (r.top < p.top + 60 || r.bottom > p.bottom - 40)) preview.scrollTop += r.top - p.top - p.height / 3;
  }
  // Pierwsze trafienie widoczne na ekranie albo niżej.
  function near() { const top = preview.getBoundingClientRect().top; now = Math.max(0, hits.findIndex((r) => r.getBoundingClientRect().bottom > top)); refresh(); reveal(); }
  function replace(all) {
    refresh();
    const free = (r) => r.startContainer.parentElement?.isContentEditable, todo = (all ? [...hits] : [hits[now]]).filter((r) => r && free(r));
    if (!todo.length) return;
    paper.focus({ preventScroll: true });
    for (const r of todo.reverse()) { const s = getSelection(); s.removeAllRanges(); s.addRange(r.cloneRange()); document.execCommand(other.value ? 'insertText' : 'delete', false, other.value); }
    sync(); input.focus(); refresh(); reveal();
    if (all) toast(t('Zamieniono: {0}', todo.length));
  }
  function open(swap = false, text) {
    const s = getSelection(), sel = text ?? (paper.contains(s.anchorNode) && !s.isCollapsed ? s.toString() : '');
    bar.hidden = false; $('findSwap').hidden = !swap;
    if (sel && !sel.includes('\n')) input.value = sel;
    hits = input.value ? collect(input.value) : []; near();
    input.focus(); input.select();
  }
  function close() { if (bar.hidden) return; const r = hits[now]; bar.hidden = true; paint(); paper.focus({ preventScroll: true }); if (r?.startContainer.isConnected) { const s = getSelection(); s.removeAllRanges(); s.addRange(r.cloneRange()); } }
  input.addEventListener('input', () => { hits = input.value ? collect(input.value) : []; near(); });
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Enter' && e.target === input) { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
    if (e.key === 'Enter' && e.target === other) { e.preventDefault(); replace(false); }
  });
  $('findPrev').addEventListener('click', () => step(-1)); $('findNext').addEventListener('click', () => step(1)); $('findClose').addEventListener('click', close);
  $('findOne').addEventListener('click', () => replace(false)); $('findAll').addEventListener('click', () => replace(true));
  onLang(refresh);
  return { open, close, refresh };
};
