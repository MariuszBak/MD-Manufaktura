// Obrazy z dysku, podane w markdown ścieżką względem dokumentu, np. obrazy/plan.png.
// Szukamy ich kolejno: w otwartym folderze, w folderze wskazanym dla tej karty, w ostatnio wskazanym,
// a w programie na komputer także obok pliku otwartego z systemu. Element <img> pamięta ścieżkę
// w data-md-src, a w src ma tymczasowy adres wczytanego pliku.
'use strict';
window.createImages = ({ paper, bar, current, workspace, changed }) => {
  const isLocal = (s) => !!s && !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(s);
  const none = () => ({ dir: null, files: null, near: null, base: [], ok: false, shared: false });
  let folder = none(), last = null, pics = new Map(), turn = 0, move = 0;
  const lost = (e) => failed(t('Nie udało się otworzyć folderu.'))(e);

  function resolve(path) {
    let p = path.split(/[?#]/)[0];
    try { p = decodeURIComponent(p); } catch { /* zostaje surowa */ }
    const out = [...folder.base];
    for (const seg of p.replace(/\\/g, '/').split('/')) {
      if (seg === '..') { if (!out.length) return null; out.pop(); } else if (seg && seg !== '.') out.push(seg);
    }
    return out.length ? out : null;
  }
  async function find(path) {
    if (folder.near) return folder.near(path).catch(() => null);
    const at = resolve(path);
    if (!at) return null;
    if (folder.files) return [...folder.files].find(([k]) => k.toLowerCase() === at.join('/').toLowerCase())?.[1] || null;
    try {
      let d = folder.dir;
      for (const seg of at.slice(0, -1)) d = await d.getDirectoryHandle(seg);
      return await (await d.getFileHandle(at[at.length - 1])).getFile();
    } catch { return null; }
  }
  const local = () => [...paper.querySelectorAll('img[data-md-src]')];
  function apply(img) {
    const hit = pics.get(img.dataset.mdSrc);
    if (!hit) img.removeAttribute('src'); else if (img.getAttribute('src') !== hit.url) img.src = hit.url;
  }
  function mark(el) {
    el.querySelectorAll('img[src]').forEach((img) => {
      const s = img.getAttribute('src');
      if (isLocal(s)) { img.dataset.mdSrc = s; apply(img); }
    });
  }
  // `again` sprawdza też pliki już wczytane, bo mogły się zmienić na dysku.
  async function load(again = false) {
    const my = ++turn, paths = [...new Set(local().map((i) => i.dataset.mdSrc))];
    if (folder.ok) {
      await Promise.all(paths.filter((p) => again || !pics.has(p)).map(async (p) => {
        const f = await find(p), old = pics.get(p), stamp = f && `${f.lastModified}/${f.size}`;
        if (my !== turn || (old && old.stamp === stamp)) return;
        if (old) URL.revokeObjectURL(old.url);
        pics.set(p, f && { url: URL.createObjectURL(f), stamp });
      }));
      if (my !== turn) return;
      local().forEach(apply);
    }
    showBar(paths);
  }
  function showBar(paths) {
    const missing = paths.filter((p) => !pics.get(p)), [text, button] = bar.children;
    bar.hidden = !missing.length;
    if (bar.hidden) return;
    const name = (p) => { try { return decodeURIComponent(p); } catch { return p; } };
    if (folder.ok) {
      text.textContent = t('Nie znaleziono: {0}', missing.slice(0, 3).map(name).join(', ')) + (missing.length > 3 ? ' ' + t('i {0} więcej', missing.length - 3) : '');
      button.textContent = t('Zmień folder'); button.hidden = folder.shared;
      return;
    }
    button.hidden = false;
    text.textContent = folder.dir ? t('Obrazy są w folderze „{0}”.', folder.dir.name) : t('Aby zobaczyć obrazy z dysku, wskaż folder dokumentu.');
    button.textContent = folder.dir ? t('Pokaż obrazy') : t('Wskaż folder');
  }
  function use(next) {
    turn++;
    pics.forEach((p) => { if (p) URL.revokeObjectURL(p.url); });
    pics = new Map(); folder = { ...none(), ...next }; api.onchange?.();
  }
  const allowed = async (dir) => await dir.queryPermission({ mode: 'read' }) === 'granted';
  // Miejsce dokumentu w folderze; null, gdy leży gdzie indziej.
  const place = async (dir) => {
    const { handle } = current(), at = handle instanceof FileSystemHandle && await dir.resolve(handle).catch(() => null);
    return at ? at.slice(0, -1) : null;
  };
  async function source() {
    const tab = current(), w = workspace().get();
    if (tab.pics) return { ...tab.pics, ok: !!tab.pics.files || await allowed(tab.pics.dir) };
    if ((w.dir || w.files) && (tab.at || !tab.handle)) return { dir: w.dir, files: w.files, ok: w.ok, base: tab.at ? tab.at.slice(0, -1) : [], shared: true };
    const base = last && await place(last);
    if (base) return { dir: last, base, ok: await allowed(last) };
    return tab.handle?.near ? { near: tab.handle.near, ok: true } : {};
  }
  // Po zmianie karty, pliku albo otwartego folderu.
  async function opened() {
    const my = ++move;
    use(none());
    const next = await source();
    if (my !== move) return;
    use(next); mark(paper); await load();
  }
  async function pick(other = false) {
    if (!other && folder.dir && !folder.ok) {
      if (folder.shared) await workspace().grant(); else if (await folder.dir.requestPermission({ mode: 'read' }) === 'granted') await opened();
      return;
    }
    if (!window.showDirectoryPicker) { input.value = ''; input.click(); return; }
    const { handle } = current();
    const dir = await showDirectoryPicker({ id: 'mdedit', mode: 'read', ...(handle instanceof FileSystemHandle && { startIn: handle }) });
    last = dir; mdDb('readwrite', (s) => s.put({ dir }, 'folder')).catch(() => {});
    current().pics = { dir, base: await place(dir) || [] }; changed(); await opened();
  }
  const input = Object.assign(document.createElement('input'), { type: 'file', webkitdirectory: true });
  input.addEventListener('change', () => {
    if (input.files.length) { current().pics = { base: [], files: new Map([...input.files].map((f) => [f.webkitRelativePath.split('/').slice(1).join('/'), f])) }; opened(); }
  });
  bar.lastElementChild.addEventListener('click', () => pick(folder.ok).catch(lost));
  addEventListener('focus', () => { if (folder.ok) load(true); });

  // Wszystkie pliki folderu ze ścieżkami względem dokumentu, najbliższe na początku.
  async function list() {
    const out = [], base = folder.base;
    const add = (at, open) => {
      let n = 0;
      while (n < base.length && n < at.length - 1 && base[n] === at[n]) n++;
      const up = base.length - n, path = '../'.repeat(up) + at.slice(n).join('/').replace(/[%?#]/g, encodeURIComponent);
      out.push({ name: at[at.length - 1], path, far: up * 2 + at.length - n, open });
    };
    if (folder.files) for (const f of folder.files.values()) add(f.webkitRelativePath.split('/').slice(1), async () => f);
    else if (folder.ok) {
      const queue = [[folder.dir, []]];
      while (queue.length && out.length < 3000) {
        const [d, at] = queue.shift();
        try {
          for await (const [name, h] of d.entries()) {
            if (name.startsWith('.') || name === 'node_modules') continue;
            if (h.kind === 'file') add([...at, name], () => h.getFile()); else if (at.length < 5) queue.push([h, [...at, name]]);
          }
        } catch { /* folder bez dostępu */ }
      }
    }
    return out.sort((a, b) => a.far - b.far || a.path.localeCompare(b.path, locale(), { numeric: true }));
  }

  const api = {
    mark, load, isLocal, pick, list,
    file: async (path) => (folder.ok ? find(path) : null),
    folder: () => ({ ok: folder.ok && !folder.near, name: folder.dir?.name || '', shared: folder.shared }),
    opened,
  };
  mdDb('readonly', (d) => d.get('folder')).then((v) => { if (!v?.dir || last) return; last = v.dir; if (current() && !folder.ok) opened(); }).catch(() => {});
  onLang(() => load());
  return api;
};
