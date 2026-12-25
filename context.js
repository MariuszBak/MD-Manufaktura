// Menu pod prawym przyciskiem w kodzie, w dokumencie i w polach tekstowych.
// Shift i prawy przycisk pokazuje menu przeglądarki, np. z podpowiedziami pisowni.
'use strict';
window.createContext = ({ cm, paper, menu, visual, source, editLocked, variants }) => {
  const INSERT = ['insert.link', 'insert.image', 'insert.table', 'insert.block', 'insert.diagram', 'insert.break'];
  const TABLE = ['table.rowAdd', 'table.colAdd', '-', 'table.rowDel', 'table.colDel'];
  const base = (picked) => [
    'edit.undo', 'edit.redo', '-', { id: 'edit.cut', enabled: picked }, { id: 'edit.copy', enabled: picked }, 'edit.paste', 'edit.plain', 'edit.all', { id: 'recipe.save', enabled: picked }, '-',
    { label: t('Formatowanie'), items: ['format.bold', 'format.italic', 'format.strike', 'format.code'] },
    { label: t('Akapit'), items: ['format.h1', 'format.h2', 'format.h3', '-', 'format.ul', 'format.ol', 'format.task', 'format.quote'] },
    { label: t('Wstaw'), items: INSERT }, '-', 'edit.find',
  ];
  // Rodzaje tego, co wskazano, np. ramki albo nagłówka. Obok nazwy widać obecny wybór.
  const kinds = (at) => variants(at).flatMap((g) => [{ label: g.label, note: g.options.find((o) => o.on)?.label, items: g.options.map((o) => ({ label: o.label, check: o.on, radio: true, run: o.run })) }, '-']);
  const copied = (p) => p.then(() => toast(t('Skopiowano.'), 2000)).catch((e) => { console.error(e); toast(t('Nie udało się skopiować.')); });
  const copyText = (text) => copied(navigator.clipboard.writeText(text));
  // Obraz trafia do schowka jako PNG. Diagram zawsze w jasnej wersji na białym tle.
  function copyImage(img, white) {
    const png = async () => {
      const pic = new Image();
      pic.crossOrigin = 'anonymous'; pic.src = img.currentSrc || img.src;
      await pic.decode();
      const k = white ? 2 : 1, c = Object.assign(document.createElement('canvas'), { width: pic.naturalWidth * k, height: pic.naturalHeight * k }), x = c.getContext('2d');
      if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
      x.drawImage(pic, 0, 0, c.width, c.height);
      return new Promise((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('PNG'))), 'image/png'); });
    };
    copied(navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]));
  }

  // ---------- Dokument ----------
  function forPaper(el) {
    const locked = el.closest('[data-source]'), blk = el.closest('.blk');
    if (locked) {
      const fig = locked.matches('figure') ? locked : locked.querySelector(':scope>figure[data-mermaid]'), pic = fig?.querySelector('img[data-tone="light"]');
      return [
        { label: locked.dataset.source, run: () => editLocked(locked) }, '-', ...(locked === blk ? kinds({ el }) : []),
        ...(pic ? [{ label: t('Kopiuj jako obraz'), run: () => copyImage(pic, true) }] : []),
        { label: t('Kopiuj kod'), run: () => copyText(fig ? '```mermaid\n' + fig.dataset.mermaid + '\n```' : source(blk)) },
        // Fragment w liście lub cytacie usuwa się razem z nią, więc tam tego nie ma.
        ...(locked === blk ? ['-', { label: t('Usuń'), run: () => visual.drop(blk) }] : []),
        '-', 'edit.undo', 'edit.redo', '-', { label: t('Wstaw'), items: INSERT },
      ];
    }
    const img = el.closest('img'), a = el.closest('a[href]'), own = [];
    if (img) {
      const url = img.dataset.mdSrc || img.getAttribute('src') || '';
      own.push({ label: t('Zmień obraz…'), run: () => visual.editImage(img) }, { label: t('Kopiuj obraz'), run: () => copyImage(img) });
      if (!/^(data|blob):/i.test(url)) own.push({ label: t('Kopiuj adres'), run: () => copyText(url) });
      own.push({ label: t('Usuń obraz'), run: () => visual.dropImage(img) }, '-');
    }
    if (a) {
      const url = a.getAttribute('href');
      if (/^(https?|mailto|tel):/i.test(url)) own.push({ label: t('Otwórz link'), run: () => open(a.href, '_blank', 'noopener') });
      own.push({ label: t('Zmień link…'), run: () => visual.editLink(a) }, ...(img ? [] : [{ label: t('Kopiuj adres'), run: () => copyText(url) }]), { label: t('Usuń link'), run: () => visual.unlink(a) }, '-');
    }
    const table = el.closest('td,th') && el.closest('table');
    if (table) own.push({ label: t('Tabela'), items: [...TABLE, ...(table.parentElement === blk ? ['-', { label: t('Usuń tabelę'), run: () => visual.drop(blk) }] : [])] }, '-');
    return [...own, ...kinds({ el }), ...base(!getSelection().isCollapsed)];
  }

  // ---------- Pola tekstowe ----------
  function forField(el) {
    const on = el.selectionStart !== el.selectionEnd, exec = (what) => () => { el.focus(); document.execCommand(what); };
    const paste = async () => {
      try { const text = await navigator.clipboard.readText(); el.focus(); document.execCommand('insertText', false, el.tagName === 'INPUT' ? text.replace(/\s*\r?\n\s*/g, ' ') : text); } catch { toast(t('Przeglądarka nie pozwala wkleić z menu. Użyj Ctrl+V.')); }
    };
    return [
      { label: t('Wytnij'), key: 'Ctrl+X', enabled: on, run: exec('cut') }, { label: t('Kopiuj'), key: 'Ctrl+C', enabled: on, run: exec('copy') }, { label: t('Wklej'), key: 'Ctrl+V', run: paste },
      '-', { label: t('Zaznacz wszystko'), key: 'Ctrl+A', enabled: !!el.value, run: () => { el.focus(); el.select(); } },
    ];
  }

  addEventListener('contextmenu', (e) => {
    const el = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (!el || e.pointerType === 'touch') return;
    if (el.closest('#menu')) { e.preventDefault(); return; }
    // Klawisz menu i Shift+F10 zgłaszają to samo zdarzenie, ale bez prawego przycisku.
    const mouse = e.button === 2 || e.ctrlKey;
    if (mouse && e.shiftKey) return;
    const show = (items, at) => { e.preventDefault(); e.stopPropagation(); menu(items, mouse ? { x: e.clientX, y: e.clientY } : at); };
    if (el === cm.getInputField() || el.closest('.CodeMirror-scroll')) {
      if (mouse) {
        const p = cm.coordsChar({ left: e.clientX, top: e.clientY }, 'window'), i = cm.indexFromPos(p);
        if (!cm.somethingSelected() || i < cm.indexFromPos(cm.getCursor('from')) || i > cm.indexFromPos(cm.getCursor('to'))) cm.setCursor(p);
      }
      cm.focus();
      const c = cm.cursorCoords(true, 'window');
      show([...kinds({ pos: cm.getCursor() }), ...base(cm.somethingSelected())], { x: c.left, y: c.bottom + 4 });
    } else if (paper.contains(el)) {
      const n = getSelection().focusNode, at = !mouse && n && paper.contains(n) ? (n.nodeType === 1 ? n : n.parentElement) : el;
      paper.focus({ preventScroll: true });
      const r = getSelection().rangeCount ? getSelection().getRangeAt(0).getBoundingClientRect() : null, box = r?.height ? r : at.getBoundingClientRect();
      show(forPaper(at), { x: box.left, y: Math.min(box.bottom + 4, innerHeight - 40) });
    } else if (el.matches('textarea,input:not([type]),input[type=text],input[type=search]') && !el.closest('#palette')) {
      const r = el.getBoundingClientRect();
      show(forField(el), { x: r.left + 8, y: r.bottom + 4 });
    }
  }, true);
};
