// Pisanie i formatowanie wprost w wyrenderowanym dokumencie.
// Zmiany w DOM zgłasza przez `changed()`, a cofanie oddaje edytorowi kodu przez `undo(krok)`.
'use strict';
window.createVisual = ({ paper, changed, undo, ask, clean }) => {
  const sel = () => getSelection();
  const inPaper = () => sel().rangeCount > 0 && paper.contains(sel().anchorNode) && paper.contains(sel().focusNode);
  const up = (css, n = sel().anchorNode) => {
    const el = n && (n.nodeType === 1 ? n : n.parentElement), hit = el?.closest(css);
    return hit && hit !== paper && paper.contains(hit) ? hit : null;
  };
  const exec = (cmd, val) => document.execCommand(cmd, false, val);
  const make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  exec('defaultParagraphSeparator', 'p');

  function caret(node, end = false) {
    const r = document.createRange();
    r.selectNodeContents(node); r.collapse(!end);
    sel().removeAllRanges(); sel().addRange(r);
  }
  function selectAll(node) { const r = document.createRange(); r.selectNodeContents(node); sel().removeAllRanges(); sel().addRange(r); }
  // Przenosi węzły bez gubienia zaznaczenia.
  function keep(fn) {
    const s = sel(), a = s.anchorNode, ao = s.anchorOffset, f = s.focusNode, fo = s.focusOffset;
    fn();
    if (a?.isConnected && f?.isConnected) { try { s.setBaseAndExtent(a, ao, f, fo); } catch { /* węzeł się skrócił */ } }
  }
  const top = () => {
    let n = inPaper() ? sel().focusNode : paper.lastChild;
    while (n && n.parentNode !== paper) n = n.parentNode;
    return n;
  };
  function newBlock(el, after = top()) {
    const b = make('<div class="blk"></div>');
    b.append(el);
    const empty = after && !after.textContent.trim() && !after.querySelector('img,hr,input,table,pre,.page-break');
    if (after) after.after(b); else paper.append(b);
    if (empty) after.remove();
    return el;
  }
  const paragraph = (after) => { const p = newBlock(make('<p><br></p>'), after); caret(p); p.scrollIntoView({ block: 'nearest' }); changed(); };
  function ensureStart() {
    if (!paper.firstElementChild) { const p = newBlock(make('<p><br></p>'), null); caret(p); }
  }

  // ---------- Listy ----------
  const box = (li) => li.querySelector(':scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]');
  const addBox = (li) => { (li.firstElementChild?.tagName === 'P' ? li.firstElementChild : li).prepend(make('<input type="checkbox">'), ' '); };
  const ownText = (li) => [...li.childNodes].filter((n) => !/^(UL|OL)$/.test(n.tagName)).map((n) => n.textContent).join('').trim();
  function indentItem(li) {
    const prev = li.previousElementSibling;
    if (prev?.tagName !== 'LI') return;
    keep(() => {
      let sub = prev.lastElementChild;
      if (!/^(UL|OL)$/.test(sub?.tagName)) { sub = document.createElement(li.parentElement.tagName); prev.append(sub); }
      sub.append(li);
    });
  }
  function outdentItem(li) {
    const parent = li.parentElement, host = parent.parentElement?.closest('li');
    if (!host || !paper.contains(host)) return;
    keep(() => {
      const rest = [];
      for (let n = li.nextElementSibling; n; n = n.nextElementSibling) rest.push(n);
      if (rest.length) { const sub = document.createElement(parent.tagName); sub.append(...rest); li.append(sub); }
      host.after(li);
      if (!parent.children.length) parent.remove();
    });
  }
  const items = () => {
    const l = up('li') && up('ul,ol');
    if (!l) return [];
    const r = sel().getRangeAt(0), hit = [...l.children].filter((li) => r.intersectsNode(li));
    return hit.length ? hit : [up('li')];
  };
  function toList(kind) {
    const l = up('ul,ol'), its = items();
    if (kind === 'task') {
      if (!l) exec('insertUnorderedList');
      const now = l ? its : items(), off = l && now.every(box);
      keep(() => now.forEach((li) => {
        const b = box(li);
        if (off) { const sp = b.nextSibling; if (sp?.nodeType === 3) sp.data = sp.data.replace(/^ /, ''); b.remove(); } else if (!b) addBox(li);
      }));
      return;
    }
    const boxes = its.map(box).filter(Boolean);
    boxes.forEach((b) => keep(() => b.remove()));
    if (boxes.length && kind === 'ul' && l.tagName === 'UL') return;
    exec(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
  }

  // ---------- Formatowanie ----------
  function toggleCode() {
    const c = up('code');
    if (c && !up('pre')) { keep(() => c.replaceWith(...c.childNodes)); return; }
    const r = sel().getRangeAt(0);
    if (r.collapsed || up('pre')) return;
    const text = r.toString();
    if (!text.trim() || up('.blk', r.startContainer) !== up('.blk', r.endContainer)) return;
    r.deleteContents();
    const el = document.createElement('code');
    el.textContent = text; r.insertNode(el); selectAll(el);
  }
  function toggleQuote() {
    const q = up('blockquote');
    if (q) { keep(() => q.replaceWith(...q.childNodes)); return; }
    let n = sel().focusNode;
    while (n && n.parentElement && !n.parentElement.classList.contains('blk')) n = n.parentNode;
    if (!n || n === paper) return;
    keep(() => { const b = document.createElement('blockquote'); n.replaceWith(b); b.append(n.nodeType === 3 ? Object.assign(document.createElement('p'), { textContent: n.data }) : n); });
  }
  // Plik obok dokumentu, a nie adres strony: znane rozszerzenie albo folder bez kropki w nazwie.
  const isFile = (u) => /^[^/]+\.(md|markdown|txt|pdf|docx?|xlsx?|pptx?|csv|zip|png|jpe?g|gif|svg|webp|html?)([#?]|$)/i.test(u) || /^[^/.:@\s]+\//.test(u);
  const safeUrl = (u) => {
    u = u.trim();
    if (!u) return '';
    if (isFile(u)) return u;
    if (/^(https?:|mailto:|tel:|#|\/|\.)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(u)) return '';
    return /^[^\s/@]+@[^\s/@]+$/.test(u) ? 'mailto:' + u : 'https://' + u;
  };
  const imageUrl = (u) => {
    u = u.trim().replace(/^"(.*)"$/, '$1');
    if (/^(https?:|data:image\/)/i.test(u)) return u;
    if (/^www\./i.test(u)) return 'https://' + u;
    if (/^([a-z][a-z0-9+.-]*:|\/|\\)/i.test(u)) return '';
    return u.replace(/\\/g, '/');
  };
  async function link(img, pic) {
    if (img && !pic) pic = pickedImage();
    if (pic) { editImage(pic); return; }
    const a = !img && up('a');
    if (a) selectAll(a);
    const r = sel().getRangeAt(0).cloneRange(), text = r.toString();
    const got = await ask({ img, url: a ? a.getAttribute('href') : '', text });
    paper.focus({ preventScroll: true });
    if (!r.startContainer.isConnected) return;
    sel().removeAllRanges(); sel().addRange(r);
    if (!got) return;
    const { url } = got;
    if (got.remove) { if (a) keep(() => a.replaceWith(...a.childNodes)); changed(); return; }
    if (img) {
      const el = make(`<img src="${esc(url)}" alt="${esc(got.text)}">`);
      r.collapse(false); r.insertNode(el); r.setStartAfter(el); r.collapse(true); sel().removeAllRanges(); sel().addRange(r);
    } else if (a) { a.setAttribute('href', url); if (got.text && got.text !== text) a.textContent = got.text; } else {
      const el = document.createElement('a');
      el.setAttribute('href', url);
      if (text && got.text === text) el.append(r.extractContents()); else { r.deleteContents(); el.textContent = got.text || url; }
      r.insertNode(el); caret(el, true);
    }
    changed();
  }
  const pickedImage = () => {
    if (!inPaper() || sel().isCollapsed) return null;
    const box = sel().getRangeAt(0).cloneContents(), all = box.querySelectorAll('img');
    return all.length === 1 && !box.textContent.trim() ? [...paper.querySelectorAll('img')].find((i) => sel().getRangeAt(0).intersectsNode(i)) : null;
  };
  async function editImage(el) {
    const got = await ask({ img: true, url: el.dataset.mdSrc || el.getAttribute('src') || '', text: el.alt });
    paper.focus({ preventScroll: true });
    if (!got || !el.isConnected) return;
    const b = up('.blk', el);
    if (got.remove) { dropImage(el); return; }
    el.removeAttribute('data-md-src'); el.setAttribute('src', got.url); el.alt = got.text;
    changed(b);
  }
  function dropImage(el) {
    const p = el.parentElement, b = up('.blk', el);
    el.remove();
    if (!p.textContent.trim() && !p.querySelector('img')) p.append(document.createElement('br'));
    caret(p); changed(b);
  }
  function unlink(a) { const b = up('.blk', a); keep(() => a.replaceWith(...a.childNodes)); changed(b); }
  // Usuwa cały fragment dokumentu, np. diagram albo tabelę.
  function drop(b) {
    const next = b.nextElementSibling || b.previousElementSibling;
    b.remove(); ensureStart();
    if (next) caret(next, next === paper.lastElementChild && !next.nextElementSibling && !b.nextElementSibling);
    changed();
  }
  const MARKS = { bold: 'strong,b', italic: 'em,i', strike: 's,del,strike', code: 'code', h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote' };
  // Czy kursor stoi w tekście z tym formatowaniem.
  const has = (cmd) => {
    if (!inPaper()) return false;
    const li = up('li'), l = li && up('ul,ol');
    if (cmd === 'task') return !!li && !!box(li);
    if (cmd === 'ul' || cmd === 'ol') return l?.tagName === cmd.toUpperCase() && !box(li);
    return !!up(MARKS[cmd]);
  };
  paper.addEventListener('dblclick', (e) => {
    if (e.target.tagName !== 'IMG' || e.target.closest('[contenteditable=false]')) return;
    e.preventDefault(); editImage(e.target);
  });
  const tableCell = () => up('td,th');
  const cellAt = (t, y, x) => t.rows[y]?.cells[x];
  function addRow(after) {
    const row = document.createElement('tr');
    for (const c of after.cells) {
      const td = make('<table><tr><td><br></td></tr></table>').querySelector('td');
      if (c.hasAttribute('align')) td.setAttribute('align', c.getAttribute('align'));
      row.append(td);
    }
    if (after.parentElement.tagName === 'THEAD') {
      const t = after.closest('table');
      (t.tBodies[0] || t.appendChild(document.createElement('tbody'))).prepend(row);
    } else after.after(row);
    return row;
  }
  const tableCmd = {
    rowAdd: (c, t, x) => caret(addRow(c.parentElement).cells[x]),
    colAdd: (c, t, x) => {
      for (const r of t.rows) { const n = document.createElement(r.cells[x]?.tagName || 'TD'); n.append(document.createElement('br')); if (r.cells[x]) r.cells[x].after(n); else r.append(n); }
      caret(c.nextElementSibling);
    },
    rowDel: (c, t, x) => {
      const y = c.parentElement.rowIndex;
      if (y === 0) return; // nagłówek jest w markdown wymagany
      c.parentElement.remove(); caret(cellAt(t, Math.min(y, t.rows.length - 1), x));
    },
    colDel: (c, t, x) => {
      if (t.rows[0].cells.length === 1) { const b = up('.blk', t); t.remove(); paragraph(b); return; }
      const y = c.parentElement.rowIndex;
      for (const r of [...t.rows]) r.cells[x]?.remove();
      caret(cellAt(t, y, Math.max(0, x - 1)));
    },
  };
  function run(cmd) {
    paper.focus({ preventScroll: true });
    if (!inPaper()) { ensureStart(); if (!inPaper()) caret(paper.lastElementChild.lastElementChild || paper.lastElementChild, true); }
    if (up('[contenteditable=false]') && !['table', 'block', 'break'].includes(cmd)) return;
    const cell = tableCell();
    if (tableCmd[cmd]) { if (cell) { tableCmd[cmd](cell, cell.closest('table'), cell.cellIndex); changed(); } return; }
    if (cmd === 'link' || cmd === 'image') { link(cmd === 'image'); return; }
    const plain = up('pre'), blockCmd = /^(h\d|ul|ol|task|quote)$/.test(cmd);
    if ((plain && !['table', 'block', 'break'].includes(cmd)) || (cell && blockCmd)) return;
    exec('styleWithCSS', false);
    switch (cmd) {
      case 'bold': if (up('h1,h2,h3,h4,h5,h6,th')) return; exec('bold'); break;
      case 'italic': exec('italic'); break;
      case 'strike': exec('strikeThrough'); break;
      case 'code': toggleCode(); break;
      case 'h1': case 'h2': case 'h3': exec('formatBlock', up(cmd) ? 'p' : cmd); break;
      case 'ul': case 'ol': case 'task': toList(cmd); break;
      case 'quote': toggleQuote(); break;
      case 'block': { const w = t('kod'), c = newBlock(make(`<pre><code>${w}\n</code></pre>`)).firstChild.firstChild; sel().setBaseAndExtent(c, 0, c, w.length); break; }
      case 'table': {
        const tab = newBlock(make(`<table><thead><tr><th>${esc(t('Kolumna 1'))}</th><th>${esc(t('Kolumna 2'))}</th></tr></thead><tbody><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table>`));
        selectAll(tab.rows[0].cells[0]); break;
      }
      case 'break': { const b = newBlock(make('<div class="page-break" contenteditable="false"></div>')); paragraph(b.parentElement); return; }
      default: return;
    }
    changed();
  }

  // ---------- Klawiatura ----------
  const before = (el) => { const r = document.createRange(); r.selectNodeContents(el); r.setEnd(sel().anchorNode, sel().anchorOffset); return r.toString(); };
  const after = (el) => { const r = document.createRange(); r.selectNodeContents(el); r.setStart(sel().anchorNode, sel().anchorOffset); return r.toString(); };
  const STARTS = { '-': 'ul', '*': 'ul', '1.': 'ol', '>': 'quote', '[]': 'task', '[ ]': 'task', '```': 'block' };
  // Znacznik markdown i spacja na początku akapitu zmieniają go w listę, nagłówek itd.
  function shortcut() {
    if (!sel().isCollapsed || up('li,td,th,pre,h1,h2,h3,h4,h5,h6')) return false;
    const p = up('p');
    if (!p) return false;
    const t = before(p), cmd = STARTS[t] || (/^#{1,6}$/.test(t) ? 'h' + t.length : null);
    if (!cmd) return false;
    const r = document.createRange();
    r.selectNodeContents(p); r.setEnd(sel().anchorNode, sel().anchorOffset); r.deleteContents();
    if (!p.textContent && !p.querySelector('img,br')) p.append(document.createElement('br'));
    caret(p);
    if (cmd[0] === 'h') { exec('formatBlock', cmd); changed(); } else run(cmd);
    return true;
  }
  paper.addEventListener('keydown', (e) => {
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey, k = e.key.toLowerCase();
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.isComposing) return;
    if (mod && (k === 'z' || k === 'y')) { stop(); undo(k === 'y' || e.shiftKey ? 1 : -1); return; }
    if (mod && !e.shiftKey && { b: 1, i: 1, e: 1, k: 1 }[k]) { stop(); run({ b: 'bold', i: 'italic', e: 'code', k: 'link' }[k]); return; }
    if (mod && k === 'u') { stop(); return; }
    if (mod && e.key === 'Enter') { stop(); paragraph(top()); return; }
    if (mod || !inPaper()) return;
    const li = up('li'), cell = tableCell(), pre = up('pre');
    if (e.key === ' ' && shortcut()) { stop(); return; }
    if (e.key === 'Tab') {
      if (cell) {
        stop();
        const t = cell.closest('table'), all = [...t.querySelectorAll('th,td')], i = all.indexOf(cell) + (e.shiftKey ? -1 : 1);
        if (i >= all.length) { caret(addRow(cell.parentElement).cells[0]); changed(); } else if (i >= 0) selectAll(all[i]);
      } else if (li) { stop(); (e.shiftKey ? outdentItem : indentItem)(li); changed(); } else if (pre && !e.shiftKey) { stop(); exec('insertText', '    '); }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      if (pre || cell) { stop(); exec('insertLineBreak'); return; }
      if (li && box(li)) {
        if (!ownText(li)) { const b = box(li); if (b.nextSibling?.nodeType === 3) b.nextSibling.data = ''; b.remove(); caret(li); return; }
        stop(); exec('insertParagraph');
        const now = up('li');
        if (now && now !== li && !box(now)) { addBox(now); const s = box(now).nextSibling; sel().collapse(s, 1); }
        changed();
      }
      return;
    }
    if (e.key === 'ArrowDown' && top() === paper.lastElementChild) {
      if ((pre && !after(pre).replace(/\n$/, '').includes('\n')) || (cell && !cell.parentElement.nextElementSibling && cell.closest('table').rows.length - 1 === cell.parentElement.rowIndex)) { stop(); paragraph(top()); }
    }
  });
  // Gdy zaznaczone jest wszystko, zaczynamy od pustego akapitu, a nie w resztce pierwszego bloku.
  function clearAll() {
    const bare = (s) => s.replace(/\s/g, '');
    if (!inPaper() || sel().isCollapsed || bare(sel().getRangeAt(0).toString()) !== bare(paper.textContent)) return false;
    paper.replaceChildren(); ensureStart(); changed();
    return true;
  }
  paper.addEventListener('beforeinput', (e) => {
    if (/^(delete|insertText|insertParagraph)/.test(e.inputType) && clearAll()) { e.preventDefault(); if (e.inputType === 'insertText' && e.data) exec('insertText', e.data); return; }
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); undo(e.inputType === 'historyRedo' ? 1 : -1); }
  });
  paper.addEventListener('input', (e) => { if (e.target.type !== 'checkbox') changed(); });
  paper.addEventListener('change', (e) => { if (e.target.type === 'checkbox') changed(up('.blk', e.target)); });
  paper.addEventListener('focus', ensureStart);
  // Kliknięcie pod treścią dodaje akapit na końcu.
  paper.addEventListener('mousedown', (e) => {
    const last = paper.lastElementChild;
    if (e.target !== paper || !last || e.clientY <= last.getBoundingClientRect().bottom) return;
    e.preventDefault(); paper.focus({ preventScroll: true });
    const p = last.lastElementChild;
    if (p?.tagName === 'P') caret(p, true); else paragraph(last);
  });
  paper.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); const h = a.getAttribute('href'); if (!h.startsWith('#') && safeUrl(h)) open(a.href, '_blank', 'noopener'); }
  });
  paper.addEventListener('paste', (e) => {
    const d = e.clipboardData, text = d.getData('text/plain'), html = d.getData('text/html');
    e.preventDefault();
    if (!text && !html) return;
    clearAll();
    if (!html || up('pre,td,th,h1,h2,h3,h4,h5,h6')) {
      const t = up('td,th,h1,h2,h3,h4,h5,h6') ? text.replace(/\s*\r?\n\s*/g, ' ') : text.replace(/\r\n?/g, '\n');
      const pre = up('pre');
      if (pre) { const r = sel().getRangeAt(0), n = document.createTextNode(t); r.deleteContents(); r.insertNode(n); sel().collapse(n, n.length); changed(); } else exec('insertText', t);
      return;
    }
    exec('insertHTML', clean(html));
  });
  // Obraz wybrany z drzewa plików trafia w miejsce kursora.
  function insertImage(url, alt) {
    paper.focus({ preventScroll: true });
    if (!inPaper() || up('pre,[contenteditable=false]')) paragraph(top());
    const el = make(`<img src="${esc(url)}" alt="${esc(alt)}">`), r = sel().getRangeAt(0);
    r.collapse(false); r.insertNode(el); r.setStartAfter(el); r.collapse(true); sel().removeAllRanges(); sel().addRange(r);
    changed();
  }
  return { run, insertImage, editImage, dropImage, unlink, drop, has, editLink: (a) => { caret(a); return link(false); }, urlFor: (img, u) => (img ? imageUrl : safeUrl)(u), inTable: () => inPaper() && !!tableCell() };
};
