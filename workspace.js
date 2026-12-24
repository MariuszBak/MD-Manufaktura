// Otwarty folder: drzewo plików w panelu bocznym oraz tworzenie, zmiana nazwy i usuwanie.
// Położenie pliku to tablica nazw od folderu głównego, np. ['oferty', 'Oferta.md'].
'use strict';
window.createWorkspace = ({ store, open, menu, changed, insertImage, moved, removed }) => {
  const $ = (id) => document.getElementById(id), tree = $('tree'), empty = $('treeEmpty');
  const TEXT = /\.(md|markdown|txt)$/i, IMG = /\.(png|jpe?g|gif|svg|webp|avif|bmp|ico)$/i, SKIP = /^(\.|node_modules$|\$RECYCLE\.BIN$|System Volume Information$)/i;
  let ws = { dir: null, files: null, ok: false, name: '' };
  let kids = new Map(), opened = new Set(), active = '', focusAt = '', rootPath = '', showAll = store.get('mdedit.showAll') === '1', drawing = 0;
  const key = (at) => at.join('/');
  const byName = (a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, locale(), { numeric: true }) : a.kind === 'directory' ? -1 : 1);
  const denied = (e) => { if (e?.name === 'NotAllowedError' && ws.dir) { ws.ok = false; draw(); } };

  // ---------- Odczyt ----------
  async function read(at) {
    const out = [];
    if (ws.files) {
      const pre = at.length ? key(at) + '/' : '', dirs = new Set();
      for (const [p, file] of ws.files) {
        if (!p.startsWith(pre)) continue;
        const [name, ...more] = p.slice(pre.length).split('/');
        if (!more.length) out.push({ name, kind: 'file', file, at: [...at, name] }); else if (!dirs.has(name)) { dirs.add(name); out.push({ name, kind: 'directory', at: [...at, name] }); }
      }
    } else {
      const dir = await folderAt(at);
      for await (const [name, handle] of dir.entries()) out.push({ name, kind: handle.kind, handle, at: [...at, name] });
    }
    return out.filter((n) => !SKIP.test(n.name)).sort(byName);
  }
  async function folderAt(at) { let d = ws.dir; for (const s of at) d = await d.getDirectoryHandle(s); return d; }
  const visible = (n) => showAll || n.kind === 'directory' || TEXT.test(n.name) || IMG.test(n.name);
  const getFile = (n) => (n.file ? Promise.resolve(n.file) : n.handle.getFile());
  // Wszystkie pliki tekstowe folderu, do wyszukiwania.
  async function texts(max = 3000) {
    const out = [], queue = [[]];
    if (!ws.ok) return out;
    while (queue.length && out.length < max) {
      const at = queue.shift();
      try { for (const n of await read(at)) if (n.kind === 'directory') { if (at.length < 8) queue.push(n.at); } else if (TEXT.test(n.name)) out.push(n); } catch { /* folder bez dostępu */ }
    }
    return out;
  }
  async function nodeAt(at) { return ws.ok ? (await read(at.slice(0, -1)).catch(() => [])).find((n) => n.name === at[at.length - 1]) || null : null; }
  // Miejsce pliku w folderze; null, gdy leży gdzie indziej.
  async function place(handle, path) {
    if (!ws.dir || !handle) return null;
    if (handle instanceof FileSystemHandle) return ws.dir.resolve(handle).catch(() => null);
    const p = path?.replace(/\\/g, '/');
    return p && rootPath && p.toLowerCase().startsWith(rootPath.toLowerCase()) ? p.slice(rootPath.length).split('/') : null;
  }

  // ---------- Otwieranie folderu ----------
  async function use(next) {
    ws = { dir: null, files: null, ok: false, name: '', ...next };
    kids = new Map(); active = focusAt = rootPath = ''; opened = new Set(next.opened || []);
    if (ws.ok) await findRoot();
    remember(); await refresh(); changed();
  }
  // Program na komputer zna ścieżki. Dzięki nim plik otwarty z systemu trafia na swoje miejsce w drzewie.
  async function findRoot() {
    if (!window.desktop || !ws.dir) return;
    for (const n of await texts(1)) { const p = (await desktop.locate(about(n.at, await n.handle.getFile()))).replace(/\\/g, '/'); if (p.endsWith(key(n.at))) rootPath = p.slice(0, -key(n.at).length); }
  }
  const about = (at, file) => ({ name: ws.name, at, size: file.size, time: file.lastModified });
  const remember = () => mdDb('readwrite', (s) => (ws.dir ? s.put({ dir: ws.dir, opened: [...opened] }, 'workspace') : s.delete('workspace'))).catch(() => {});
  async function pick() {
    if (!window.showDirectoryPicker) { input.value = ''; input.click(); return; }
    const dir = await showDirectoryPicker({ id: 'mdedit-folder', mode: 'readwrite' });
    await use({ dir, ok: true, name: dir.name });
  }
  const input = Object.assign(document.createElement('input'), { type: 'file', webkitdirectory: true });
  input.addEventListener('change', () => {
    const all = [...input.files];
    if (all.length) use({ ok: true, name: all[0].webkitRelativePath.split('/')[0], files: new Map(all.map((f) => [f.webkitRelativePath.split('/').slice(1).join('/'), f])) });
  });
  async function grant() {
    if (!ws.dir || ws.ok) return ws.ok;
    if (await ws.dir.requestPermission({ mode: 'readwrite' }) !== 'granted') return false;
    ws.ok = true; await findRoot(); await refresh(); changed();
    return true;
  }
  async function restore() {
    try {
      const v = await mdDb('readonly', (s) => s.get('workspace'));
      if (v?.dir) { await use({ dir: v.dir, name: v.dir.name, opened: v.opened, ok: await v.dir.queryPermission({ mode: 'readwrite' }) === 'granted' }); return; }
    } catch (e) { console.error(e); }
    draw();
  }

  // ---------- Drzewo ----------
  async function refresh() {
    if (ws.ok) {
      const next = new Map();
      try {
        next.set('', await read([]));
        for (const k of [...opened].sort()) { try { next.set(k, await read(k.split('/'))); } catch { opened.delete(k); } }
        kids = next;
      } catch (e) { denied(e); }
    }
    draw();
  }
  const rows = (at = '') => (kids.get(at) || []).filter(visible).flatMap((n) => [n, ...(n.kind === 'directory' && opened.has(key(n.at)) ? rows(key(n.at)) : [])]);
  const svg = (id) => `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`;
  function draw() {
    const has = ws.dir || ws.files, focus = tree.contains(document.activeElement);
    $('treeName').textContent = ws.name; $('treeName').title = ws.name; $('treeHead').hidden = !has;
    $('treeTools').hidden = !ws.ok || !ws.dir; tree.hidden = !ws.ok; empty.hidden = !!ws.ok;
    if (!ws.ok) {
      $('treeHint').textContent = has ? t('Folder „{0}” jest zapamiętany. Przeglądarka potrzebuje zgody, żeby go pokazać.', ws.name) : t('Otwórz folder, a zobaczysz tu jego pliki. Obrazy z tego folderu pokażą się w dokumentach same.');
      $('treeOpen').textContent = has ? t('Pokaż pliki') : t('Otwórz folder');
      return;
    }
    const all = rows();
    if (!all.some((n) => key(n.at) === focusAt)) focusAt = all.some((n) => key(n.at) === active) ? active : all.length ? key(all[0].at) : '';
    tree.replaceChildren(...all.map((n) => {
      const el = document.createElement('div'), name = document.createElement('span'), k = key(n.at), dir = n.kind === 'directory', on = opened.has(k);
      el.className = 'node' + (k === active ? ' on' : '') + (dir ? ' dir' : ''); el._node = n;
      el.setAttribute('role', 'treeitem'); el.setAttribute('aria-level', n.at.length); if (dir) el.setAttribute('aria-expanded', on); else el.setAttribute('aria-selected', k === active);
      el.tabIndex = k === focusAt ? 0 : -1; el.style.setProperty('--level', n.at.length - 1); el.title = n.name;
      el.innerHTML = dir ? svg('i-chev') : svg(IMG.test(n.name) ? 'i-image' : 'i-doc');
      name.textContent = n.name; el.append(name);
      return el;
    }));
    if (!all.length) { const p = document.createElement('p'); p.textContent = t('Nie ma tu jeszcze dokumentów.'); tree.append(p); }
    if (focus) tree.querySelector('[tabindex="0"]')?.focus();
  }
  function focusRow(el) { if (!el) return; focusAt = key(el._node.at); tree.querySelectorAll('[tabindex="0"]').forEach((x) => { x.tabIndex = -1; }); el.tabIndex = 0; el.focus(); }
  async function toggle(n, on = !opened.has(key(n.at))) {
    const k = key(n.at);
    if (on) { try { kids.set(k, await read(n.at)); opened.add(k); } catch (e) { denied(e); return; } } else opened.delete(k);
    draw(); remember();
  }
  async function choose1(n, keep) {
    if (n.kind === 'directory') return toggle(n);
    try {
      const file = await getFile(n);
      if (!IMG.test(n.name)) return await open(file, n.handle || null, { at: n.at, preview: !keep });
      const url = URL.createObjectURL(file);
      const got = await choose({ title: n.name, text: n.at.length > 1 ? key(n.at.slice(0, -1)) : '', image: url, buttons: [['insert', t('Wstaw do dokumentu')]], cancel: t('Zamknij') });
      URL.revokeObjectURL(url);
      if (got) insertImage(n.at);
    } catch (e) { denied(e); failed(t('Nie udało się otworzyć pliku.'))(e); }
  }
  const hit = (e) => e.target.closest('.node');
  tree.addEventListener('click', (e) => { const el = hit(e); if (el) { focusRow(el); choose1(el._node, e.detail > 1); } });
  tree.addEventListener('keydown', (e) => {
    const el = hit(e); if (!el) return;
    const all = [...tree.querySelectorAll('.node')], i = all.indexOf(el), n = el._node, on = opened.has(key(n.at));
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown') focusRow(all[i + 1]); else if (e.key === 'ArrowUp') focusRow(all[i - 1]); else if (e.key === 'Home') focusRow(all[0]); else if (e.key === 'End') focusRow(all[all.length - 1]);
    else if (e.key === 'ArrowRight') { if (n.kind === 'directory') { if (on) focusRow(all[i + 1]); else toggle(n, true); } } else if (e.key === 'ArrowLeft') { if (on) toggle(n, false); else focusRow(all.find((x) => key(x._node.at) === key(n.at.slice(0, -1)))); }
    else if (e.key === 'Enter' || e.key === ' ') choose1(n, e.key === 'Enter'); else if (e.key === 'F2') rename(n); else if (e.key === 'Delete') remove(n); else return;
    e.preventDefault();
  });
  tree.addEventListener('contextmenu', (e) => {
    const n = hit(e)?._node, inDir = !n ? [] : n.kind === 'directory' ? n.at : n.at.slice(0, -1);
    e.preventDefault();
    if (n) focusRow(hit(e));
    const make = ws.dir ? [{ label: t('Nowy plik'), run: () => create(inDir, false) }, { label: t('Nowy folder'), run: () => create(inDir, true) }] : [];
    const own = n ? [
      ...(n.kind === 'file' ? [{ label: t('Otwórz'), run: () => choose1(n, true) }] : []),
      ...(ws.dir && n.kind === 'file' ? [{ label: t('Zmień nazwę…'), key: 'F2', run: () => rename(n) }] : []),
      ...(ws.dir ? [{ label: t('Usuń…'), key: 'Delete', run: () => remove(n) }] : []),
    ] : [{ label: t('Odśwież'), run: refresh }, { label: t('Zamknij folder'), run: () => use({}) }];
    if (own.length || make.length) menu([...own, ...(own.length && make.length ? ['-'] : []), ...make], { x: e.clientX || 60, y: e.clientY || 120 });
  });

  // ---------- Zmiany na dysku ----------
  const badName = (v) => !v || /[\\/:*?"<>|\u0000-\u001f]/.test(v) || /^\.+$/.test(v) || /[. ]$/.test(v);
  async function askName(title, value, label, at) {
    for (;;) {
      const got = await choose({ title, input: value, buttons: [['ok', label]] });
      if (!got) return null;
      value = got.value;
      if (badName(value)) { toast(t('Nazwa nie może być pusta ani zawierać znaków \\ / : * ? " < > |')); continue; }
      return value;
    }
  }
  const taken = async (at, name) => (await read(at)).some((n) => n.name.toLowerCase() === name.toLowerCase());
  async function create(at, folder) {
    try {
      let name = await askName(folder ? t('Nowy folder') : t('Nowy plik'), folder ? '' : t('Nowy dokument') + '.md', t('Utwórz'));
      if (!name) return;
      if (!folder && !/\.[^.]+$/.test(name)) name += '.md';
      if (await taken(at, name)) { toast(t('„{0}” już tu jest.', name)); return; }
      const dir = await folderAt(at);
      if (folder) await dir.getDirectoryHandle(name, { create: true }); else await dir.getFileHandle(name, { create: true });
      at.forEach((_, i) => opened.add(key(at.slice(0, i + 1))));
      if (folder) opened.add(key([...at, name]));
      focusAt = key([...at, name]); await refresh(); remember();
      if (!folder) await choose1(await nodeAt([...at, name]), true);
    } catch (e) { denied(e); failed(t('Nie udało się utworzyć.'))(e); }
  }
  async function rename(n) {
    if (!ws.dir || n.kind !== 'file') return;
    try {
      const name = await askName(t('Zmień nazwę'), n.name, t('Zmień')), at = n.at.slice(0, -1);
      if (!name || name === n.name) return;
      const sameLetters = name.toLowerCase() === n.name.toLowerCase();
      if (!sameLetters && await taken(at, name)) { toast(t('„{0}” już tu jest.', name)); return; }
      const dir = await folderAt(at), old = await n.handle.getFile(), data = await old.arrayBuffer();
      if (sameLetters) await dir.removeEntry(n.name); // system nie odróżnia wielkości liter
      let h;
      try {
        h = await dir.getFileHandle(name, { create: true });
        const w = await h.createWritable(); await w.write(data); await w.close();
      } catch (e) {
        if (sameLetters) { const w = await (await dir.getFileHandle(n.name, { create: true })).createWritable(); await w.write(data); await w.close(); } else await dir.removeEntry(name).catch(() => {});
        throw e;
      }
      if (!sameLetters) await dir.removeEntry(n.name);
      focusAt = key([...at, name]);
      await moved(n, { handle: h, name, at: [...at, name], file: await h.getFile() }); await refresh();
    } catch (e) { denied(e); failed(t('Nie udało się zmienić nazwy.'))(e); }
  }
  async function remove(n) {
    if (!ws.dir) return;
    const dir = n.kind === 'directory', bin = window.desktop && !dir;
    try {
      if (dir && (await read(n.at)).length) { toast(t('Folder „{0}” nie jest pusty. Najpierw usuń z niego pliki.', n.name)); return; }
      const got = await choose({ title: t('Usunąć „{0}”?', n.name), text: bin ? t('Plik trafi do kosza.') : t('Tego nie da się cofnąć. Plik nie trafi do kosza.'), buttons: [['ok', t('Usuń')]] });
      if (!got) return;
      if (bin) await desktop.trash(about(n.at, await n.handle.getFile())); else await (await folderAt(n.at.slice(0, -1))).removeEntry(n.name);
      opened.delete(key(n.at)); await removed(n); await refresh();
    } catch (e) { denied(e); failed(t('Nie udało się usunąć.'))(e); }
  }

  $('treeOpen').addEventListener('click', () => (ws.dir ? grant() : pick()).catch(failed(t('Nie udało się otworzyć folderu.'))));
  $('treeNew').addEventListener('click', () => create(here(), false));
  $('treeDir').addEventListener('click', () => create(here(), true));
  $('treeSync').addEventListener('click', refresh);
  // Nowy plik powstaje obok zaznaczonego.
  function here() { const n = rows().find((x) => key(x.at) === focusAt); return !n ? [] : n.kind === 'directory' ? n.at : n.at.slice(0, -1); }
  addEventListener('focus', () => { if (ws.ok && ws.dir) refresh(); });
  onLang(draw);

  return {
    about, pick, use, grant, restore, refresh, place, texts, getFile, nodeAt,
    get: () => ws, get showAll() { return showAll; },
    setShowAll(v) { showAll = v; store.set('mdedit.showAll', v ? '1' : '0'); draw(); },
    // Zaznacza plik aktywnej karty.
    async mark(at) {
      active = at ? key(at) : '';
      if (at && ws.ok) { let miss = false; at.slice(0, -1).forEach((_, i) => { const k = key(at.slice(0, i + 1)); if (!opened.has(k)) { opened.add(k); miss = true; } }); if (active) focusAt = active; if (miss) { await refresh(); return; } }
      draw();
    },
  };
};
