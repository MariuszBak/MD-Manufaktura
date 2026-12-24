// Karty: otwarte dokumenty. Każda ma własny tekst z historią cofania (CodeMirror.Doc), plik i kopię roboczą
// w IndexedDB: 'session' to kolejność kart, a 'tab:<id>' treść jednej karty.
'use strict';
window.createTabs = ({ cm, bar, menu, leave, enter, saveTab, changed }) => {
  const mode = cm.getOption('mode'), list = [];
  let cur = null, next = 1, keep = true, warned = false;

  const db = (fn) => (keep ? mdDb('readwrite', fn).catch((e) => {
    console.error(e);
    if (!warned) { warned = true; toast(t('Kopia robocza nie zapisuje się w tej przeglądarce. Zapisuj plik na dysku.'), 12000); }
  }) : Promise.resolve());
  const record = (b) => ({ id: b.id, name: b.name, text: b.cdoc.getValue(), dirty: b.dirty, eol: b.eol, preview: b.preview, stamp: b.stamp, at: b.at, untitled: b.untitled, pics: b.pics?.dir ? b.pics : null, handle: b.handle instanceof FileSystemHandle ? b.handle : null, desk: b.handle?.desk || null, path: b.path });
  const persist = (b) => db((s) => s.put(record(b), 'tab:' + b.id));
  const session = () => db((s) => s.put({ order: list.map((b) => b.id), active: cur?.id }, 'session'));

  function freeName() {
    const base = t('Bez nazwy');
    let n = 1;
    while (list.some((b) => b.name === (n > 1 ? `${base} ${n}` : base))) n++;
    return n > 1 ? `${base} ${n}` : base;
  }
  function add({ name, text = '', dirty = false, ...rest }, at = list.length) {
    const cdoc = new CodeMirror.Doc(text, mode);
    const b = { id: Date.now().toString(36) + next++, name: name || freeName(), untitled: !name, eol: '\n', handle: null, at: null, path: '', stamp: 0, preview: false, pics: null, top: 0, ...rest, cdoc, dirty, saved: dirty ? null : cdoc.getValue() };
    list.splice(at, 0, b);
    return b;
  }
  // Otwiera nową kartę. Podgląd i pusta nietknięta karta ustępują miejsca.
  function open(data) {
    const blank = (b) => b && !b.dirty && !b.handle && b.untitled && !b.cdoc.getValue();
    const old = data.preview || data.handle ? list.find((b) => (b.preview && !b.dirty) || (b === cur && blank(b))) : null;
    const b = add(data, old ? list.indexOf(old) : cur ? list.indexOf(cur) + 1 : list.length);
    if (old) drop(old);
    activate(b); persist(b); session();
    return b;
  }
  function drop(b) {
    const i = list.indexOf(b);
    list.splice(i, 1); db((s) => s.delete('tab:' + b.id));
    return i;
  }
  function activate(b) {
    if (b === cur) return;
    if (cur) leave(cur);
    cur = b; enter(b); session();
    draw(); bar.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // Pyta o niezapisane zmiany. Zwraca false, gdy karta ma zostać.
  async function close(b = cur) {
    if (!list.includes(b)) return true;
    if (b === cur) leave(b);
    if (b.dirty) {
      activate(b);
      const got = await choose({ title: t('Zapisać zmiany w „{0}”?', b.name), text: t('Jeśli nie zapiszesz, zmiany przepadną.'), buttons: [['save', t('Zapisz')], ['drop', t('Nie zapisuj')]] });
      if (!got) return false;
      if (got.id === 'save') { await saveTab(b); if (b.dirty) return false; }
    }
    if (!list.includes(b)) return true;
    const i = drop(b);
    if (b === cur) { cur = null; if (list.length) activate(list[Math.min(i, list.length - 1)]); else open({}); }
    draw(); session();
    return true;
  }
  async function closeAll(but) { for (const b of [...list]) if (b !== but && !await close(b)) return false; return true; }
  const step = (d) => activate(list[(list.indexOf(cur) + d + list.length) % list.length]);
  function pin(b = cur) { if (b.preview) { b.preview = false; draw(); persist(b); } }
  // Po zmianie treści, nazwy albo pliku.
  function touch(b = cur) {
    const was = `${b.dirty}|${b.preview}`;
    b.dirty = b.cdoc.getValue() !== b.saved;
    if (b.dirty) b.preview = false;
    persist(b);
    if (was !== `${b.dirty}|${b.preview}`) draw();
  }

  // ---------- Pasek ----------
  const icon = (id) => `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`;
  function draw() {
    const focus = bar.contains(document.activeElement);
    bar.replaceChildren(...list.map((b) => {
      const el = document.createElement('div'), name = document.createElement('span'), x = document.createElement('button');
      el.className = 'tab' + (b.dirty ? ' dirty' : '') + (b.preview ? ' preview' : ''); el._tab = b;
      el.setAttribute('role', 'tab'); el.setAttribute('aria-selected', b === cur); el.tabIndex = b === cur ? 0 : -1;
      el.title = (b.at?.join('/') || b.path || b.name) + (b.dirty ? ` (${t('Niezapisane zmiany').toLowerCase()})` : '');
      name.textContent = b.name;
      x.type = 'button'; x.tabIndex = -1; x.innerHTML = '<i></i>' + icon('i-x'); x.title = t('Zamknij kartę'); x.setAttribute('aria-label', `${t('Zamknij kartę')}: ${b.name}`);
      el.innerHTML = icon('i-doc'); el.append(name, x);
      return el;
    }));
    if (focus) bar.querySelector('[aria-selected="true"]')?.focus();
    changed?.();
  }
  const hit = (e) => e.target.closest('.tab')?._tab;
  bar.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  bar.addEventListener('click', (e) => { const b = hit(e); if (b) { if (e.target.closest('button')) close(b); else activate(b); } });
  bar.addEventListener('auxclick', (e) => { const b = hit(e); if (b && e.button === 1) close(b); });
  bar.addEventListener('dblclick', (e) => { const b = hit(e); if (b) pin(b); else open({}); });
  bar.addEventListener('wheel', (e) => { if (!e.deltaX) bar.scrollLeft += e.deltaY; }, { passive: true });
  bar.addEventListener('keydown', (e) => {
    const b = hit(e); if (!b) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); bar.querySelector('[aria-selected="true"]').focus(); }
    if (e.key === 'Delete') close(b);
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pin(b); cm.focus(); }
  });
  bar.addEventListener('contextmenu', (e) => {
    const b = hit(e); if (!b) return;
    e.preventDefault();
    menu([{ label: t('Zamknij'), run: () => close(b) }, { label: t('Zamknij inne'), enabled: list.length > 1, run: () => closeAll(b) }, { label: t('Zamknij wszystkie'), run: () => closeAll() }], { x: e.clientX, y: e.clientY });
  });

  // ---------- Kopie robocze ----------
  // Karty zapamiętuje tylko jedno okno aplikacji, żeby dwa nie nadpisywały sobie nawzajem kopii.
  const owner = () => new Promise((ok) => {
    if (!navigator.locks) { ok(true); return; }
    navigator.locks.request('mdedit-session', { signal: AbortSignal.timeout(700) }, () => { ok(true); return new Promise(() => {}); }).catch(() => ok(false));
  });
  async function restore(revive) {
    keep = await owner();
    if (!keep) {
      toast(t('Edytor jest już otwarty w innej karcie. W tej karcie kopie robocze się nie zapisują.'), 12000);
      addEventListener('beforeunload', (e) => { if (list.some((b) => b.dirty)) e.preventDefault(); });
      return false;
    }
    let last = null;
    try { last = JSON.parse(localStorage.getItem('mdedit.last')); localStorage.removeItem('mdedit.last'); } catch { /* brak */ }
    try {
      const s = await mdDb('readonly', (d) => d.get('session'));
      for (const id of s?.order || []) {
        const r = await mdDb('readonly', (d) => d.get('tab:' + id));
        if (!r) continue;
        if (last?.id === id && last.text !== r.text) Object.assign(r, { text: last.text, dirty: true });
        add({ ...r, handle: r.handle || (r.desk && revive(r)) || null });
      }
      if (list.length) activate(list.find((b) => b.id === s.active) || list[0]);
    } catch (e) { console.error(e); }
    return list.length > 0;
  }
  // Zapis do IndexedDB może nie zdążyć przed zamknięciem strony, a localStorage zdąży.
  addEventListener('pagehide', () => { if (keep && cur) { leave(cur); try { localStorage.setItem('mdedit.last', JSON.stringify({ id: cur.id, text: cur.cdoc.getValue() })); } catch { /* za duży dokument */ } } });

  async function find(handle, path) {
    for (const b of list) {
      if (!b.handle) continue;
      if (b.handle === handle || (path && b.path === path)) return b;
      if (handle instanceof FileSystemHandle && b.handle instanceof FileSystemHandle && await b.handle.isSameEntry(handle)) return b;
    }
    return null;
  }
  return { list, open, activate, close, closeAll, step, pin, touch, draw, find, restore, persist, get cur() { return cur; } };
};
