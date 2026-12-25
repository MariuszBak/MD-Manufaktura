// Powłoka aplikacji: polecenia, menu, skróty, pasek ikon i wyszukiwarka w górnej belce.
// Polecenie: { label, key, desk, run, on, off }. `on` mówi, czy opcja jest wybrana, `off`, czy jest niedostępna,
// a `desk` oznacza skrót, który przeglądarka zabiera dla siebie, więc działa tylko w programie na komputer.
'use strict';
window.createShell = ({ app, commands, menus, store, sources, onpanel }) => {
  const $ = (id) => document.getElementById(id);
  const mac = /Mac/.test(navigator.platform), nativeMenu = window.desktop?.platform === 'darwin';
  const keyOf = (c) => (c.key && (!c.desk || window.desktop) ? c.key : '');
  const showKey = (k) => (mac ? k.replace(/Ctrl\+/g, '⌘').replace(/Shift\+/g, '⇧') : k);
  const item = (id) => { const c = commands[id]; return { id, label: t(c.label), key: keyOf(c), check: c.on?.(), radio: c.radio, enabled: !c.off?.(), run: c.run }; };

  // ---------- Okienko menu ----------
  const pop = $('menu');
  let back = null, owner = null;
  const inside = (el) => !!el?.closest?.('#menubar,#menu,#palette,#searchTop');
  // Pamięta, gdzie się pisało, żeby polecenie z menu zadziałało na tym samym zaznaczeniu.
  function hold() {
    const el = document.activeElement, s = getSelection();
    if (inside(el)) return;
    back = { el, range: s.rangeCount ? [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset] : null };
  }
  function release() {
    if (!back) return;
    const { el, range } = back;
    back = null;
    if (!el?.isConnected || el === document.body) { document.activeElement?.blur?.(); return; }
    el.focus({ preventScroll: true });
    if (el.isContentEditable && range && el.contains(range[0]) && el.contains(range[2])) { try { getSelection().setBaseAndExtent(...range); } catch { /* treść się zmieniła */ } }
  }
  function button(it) {
    const b = document.createElement('button'), name = document.createElement('span'), key = document.createElement('kbd'), tick = document.createElement('i');
    b.type = 'button'; b.className = 'item'; b.disabled = it.enabled === false; b._it = it;
    b.setAttribute('role', it.check === undefined ? 'menuitem' : it.radio ? 'menuitemradio' : 'menuitemcheckbox');
    if (it.check !== undefined) b.setAttribute('aria-checked', !!it.check);
    if (it.id) b.dataset.do = it.id;
    name.textContent = it.label; key.textContent = it.note || showKey(it.key || '');
    if (it.items) { b.classList.add('more'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); }
    b.append(tick, name, key);
    return b;
  }
  function fill(box, items) {
    box.replaceChildren(...items.map((it) => {
      if (it === '-') return document.createElement('hr');
      if (it.head) { const p = document.createElement('p'); p.textContent = it.head; return p; }
      return button(it);
    }));
  }
  // Pozycja menu to nazwa polecenia, polecenie ze zmianami ({ id, enabled }) albo gotowy wpis. Wpis z `items` otwiera podmenu.
  const resolve = (items) => items.map((it) => (it === '-' ? it : typeof it === 'string' ? item(it) : it.id && !it.run ? { ...item(it.id), ...it } : it.items ? { ...it, items: resolve(it.items) } : it));
  let sub = null, wait = 0;
  function closeSub() {
    clearTimeout(wait);
    if (!sub) return;
    sub._from.setAttribute('aria-expanded', 'false'); sub.remove(); sub = null;
  }
  function openSub(b, first = false) {
    clearTimeout(wait);
    if (sub?._from !== b) {
      closeSub();
      sub = document.createElement('div'); sub.className = 'submenu'; sub._from = b;
      sub.setAttribute('role', 'menu'); sub.setAttribute('aria-label', b._it.label);
      fill(sub, b._it.items); pop.append(sub); b.setAttribute('aria-expanded', 'true');
      const r = b.getBoundingClientRect(), w = sub.offsetWidth, h = sub.offsetHeight;
      sub.style.left = Math.max(6, r.right + w - 2 > innerWidth - 6 ? r.left - w + 2 : r.right - 2) + 'px';
      sub.style.top = Math.max(6, Math.min(r.top - 6, innerHeight - h - 6)) + 'px';
    }
    if (first) sub.querySelector('.item:not(:disabled)')?.focus();
  }
  function openMenu(items, { x, y }, from = null) {
    hold(); setOwner(from); closeSub();
    // Otwarte okno dialogowe zasłania i blokuje resztę strony, więc menu musi być w nim.
    ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(pop);
    fill(pop, resolve(items)); pop.hidden = false;
    const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px';
    pop.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px';
    pop.focus({ preventScroll: true });
  }
  function setOwner(b) {
    owner?.setAttribute('aria-expanded', 'false');
    owner = b; b?.setAttribute('aria-expanded', 'true');
  }
  function closeMenu(restore = true) {
    if (pop.hidden) return;
    closeSub(); pop.hidden = true; setOwner(null);
    if (restore) release(); else back = null;
  }
  const choices = () => [...(sub?.contains(document.activeElement) ? sub : pop).children].filter((b) => b.matches('.item:not(:disabled)'));
  function pick(b) { if (b._it.items) { openSub(b, true); return; } const { run } = b._it; closeMenu(); run(); }
  pop.addEventListener('click', (e) => { const b = e.target.closest('.item'); if (b) pick(b); });
  pop.addEventListener('pointermove', (e) => { const b = e.target.closest('.item'); if (!b) return;
    if (b !== document.activeElement && !b.disabled) b.focus({ preventScroll: true });
    // Krótka zwłoka, żeby skos myszą do podmenu go nie zamykał.
    clearTimeout(wait);
    if (b.parentElement === pop && sub?._from !== b && (sub || b._it.items)) wait = setTimeout(() => { if (b._it.items && !b.disabled) openSub(b); else closeSub(); }, 160);
  });
  pop.addEventListener('keydown', (e) => {
    const all = choices(), i = all.indexOf(document.activeElement), go = (n) => all[(n + all.length) % all.length]?.focus();
    e.stopPropagation();
    const on = document.activeElement;
    if (e.key === 'ArrowRight' && on._it?.items) { e.preventDefault(); openSub(on, true); return; }
    if ((e.key === 'ArrowLeft' || e.key === 'Escape') && sub?.contains(on)) { e.preventDefault(); const b = sub._from; closeSub(); b.focus(); return; }
    if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i < 0 ? all.length - 1 : i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(all.length - 1);
    else if (e.key === 'Escape') closeMenu(); else if (e.key === 'Tab') closeMenu();
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && owner) { const bs = [...bar.children]; openTop(bs[(bs.indexOf(owner) + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length], true); }
    else if (e.key.length === 1 && e.key !== ' ') { const c = e.key.toLowerCase(), hit = [...all.slice(i + 1), ...all.slice(0, i + 1)].find((b) => b._it.label.toLowerCase().startsWith(c)); hit?.focus(); return; } else return;
    e.preventDefault();
  });
  addEventListener('pointerdown', (e) => { if (!pop.contains(e.target) && !bar.contains(e.target)) closeMenu(false); }, true);
  addEventListener('blur', () => closeMenu(false));
  addEventListener('resize', () => closeMenu(false));

  // ---------- Pasek menu ----------
  const bar = $('menubar');
  const list = (m) => resolve(m.items());
  function openTop(b, first = false) {
    const r = b.getBoundingClientRect();
    openMenu(list(b._menu), { x: r.left, y: r.bottom + 3 }, b);
    if (first) choices()[0]?.focus();
  }
  function drawBar() {
    bar.hidden = nativeMenu;
    bar.replaceChildren(...menus.map((m) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t(m.label); b._menu = m; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
      return b;
    }));
    sync();
  }
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (owner === b) closeMenu(); else openTop(b, e.detail === 0); });
  bar.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && owner && owner !== b && e.pointerType === 'mouse') openTop(b); });
  bar.addEventListener('keydown', (e) => {
    const bs = [...bar.children], i = bs.indexOf(e.target), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); bs[(i + d + bs.length) % bs.length].focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); openTop(e.target, true); }
    if (e.key === 'Escape') release();
  });
  // macOS: to samo menu w systemowym pasku u góry ekranu.
  let timer = 0;
  function sync() {
    if (!nativeMenu) return;
    clearTimeout(timer);
    timer = setTimeout(() => desktop.menu(menus.map((m) => ({ label: t(m.label), items: list(m).map((it) => (it === '-' || it.head ? it : { id: it.id, label: it.label, key: it.key, check: it.check, radio: it.radio, enabled: it.enabled })) }))), 200);
  }

  // ---------- Skróty ----------
  const keys = new Map();
  for (const [id, c] of Object.entries(commands)) for (const k of [keyOf(c), c.alt]) if (k) keys.set(k.toLowerCase(), id);
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return;
    if (e.key === 'F10' && !e.shiftKey && !nativeMenu) { e.preventDefault(); hold(); bar.firstElementChild.focus(); return; }
    const k = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '') + e.key.toLowerCase(), id = keys.get(k);
    if (!id || commands[id].local) return;
    e.preventDefault();
    if (!commands[id].off?.()) commands[id].run();
  });

  // ---------- Pasek ikon i panel boczny ----------
  const acts = [...document.querySelectorAll('.activity [data-panel]')];
  const narrow = matchMedia('(max-width:720px)');
  function setPanel(name, save = true) {
    app.dataset.panel = name;
    acts.forEach((b) => b.setAttribute('aria-pressed', b.dataset.panel === name));
    document.querySelectorAll('.side>section').forEach((s) => { s.hidden = s.dataset.panel !== name; });
    if (save && !narrow.matches) store.set('mdedit.panel', name);
    if (name === 'settings') drawSettings();
    if (name) store.set('mdedit.lastPanel', name);
    onpanel(name);
  }
  const showPanel = (name) => { if (app.dataset.panel !== name) setPanel(name); };
  const togglePanel = () => setPanel(app.dataset.panel ? '' : store.get('mdedit.lastPanel') || 'toc');
  acts.forEach((b) => b.addEventListener('click', () => setPanel(app.dataset.panel === b.dataset.panel ? '' : b.dataset.panel)));
  // Na wąskim ekranie panel zasłania dokument, więc znika po dotknięciu dokumentu.
  document.querySelector('.panel').addEventListener('pointerdown', () => { if (narrow.matches && app.dataset.panel) setPanel(''); });

  // Panel ustawień pokazuje te same polecenia co menu.
  const settings = $('settingsList');
  function drawSettings() {
    if (app.dataset.panel !== 'settings') return;
    const at = settings.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    fill(settings, list({ items: () => sources.settings }));
    settings.querySelectorAll('.item').forEach((b) => { const r = { menuitemradio: 'radio', menuitemcheckbox: 'checkbox' }[b.getAttribute('role')]; if (r) b.setAttribute('role', r); else b.removeAttribute('role'); });
    if (at) settings.querySelector(`[data-do="${at}"]`)?.focus();
  }
  settings.addEventListener('click', (e) => { const b = e.target.closest('.item'); if (b) { b._it.run(); drawSettings(); } });

  // ---------- Wyszukiwarka w górnej belce ----------
  const pal = $('palette'), input = $('palInput'), out = $('palList'), openBtn = $('searchTop');
  const plain = (s) => s.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
  let turn = 0;
  const all = () => Object.entries(commands).filter(([, c]) => !c.hidden && !c.off?.()).map(([id, c]) => ({ ...item(id), label: t(c.find || c.label), icon: 'i-cmd' }));
  function rank(items, q) {
    const ws = plain(q).split(/\s+/).filter(Boolean);
    return items.map((it) => { const l = plain(it.label), full = l + ' ' + plain(it.note || ''); return ws.every((w) => full.includes(w)) ? [ws.length && l.startsWith(ws[0]) ? 0 : ws.length && l.includes(ws[0]) ? 1 : 2, it] : null; }).filter(Boolean).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  async function results() {
    const my = ++turn, q = input.value.trim();
    let items;
    if (q.startsWith('>')) items = rank(all(), q.slice(1));
    else {
      const [files, heads] = await sources.find();
      if (my !== turn) return;
      items = [...rank(files, q).slice(0, 40), ...(q ? rank(heads, q).slice(0, 15) : [])];
      if (q) items.push({ label: t('Szukaj „{0}” w treści plików', q), icon: 'i-search', key: keyOf(commands['search.files']), run: () => sources.text(q) }, ...(items.length < 6 ? rank(all(), q).slice(0, 6) : []));
    }
    out.replaceChildren(...items.slice(0, 60).map((it) => {
      const b = button({ ...it, check: undefined });
      b.setAttribute('role', 'option'); b.tabIndex = -1; b.firstElementChild.outerHTML = `<svg class="i" aria-hidden="true"><use href="#${it.icon || 'i-doc'}"/></svg>`;
      return b;
    }));
    if (!items.length) { const p = document.createElement('p'); p.textContent = q ? t('Nic nie pasuje.') : t('Wpisz nazwę pliku lub nagłówek.'); out.append(p); }
    mark(0);
  }
  function mark(i) {
    const bs = [...out.querySelectorAll('.item')];
    if (!bs.length) { input.removeAttribute('aria-activedescendant'); return; }
    const n = (i + bs.length) % bs.length;
    bs.forEach((b, k) => { b.id = 'pal' + k; b.setAttribute('aria-selected', k === n); });
    input.setAttribute('aria-activedescendant', 'pal' + n);
    bs[n].scrollIntoView({ block: 'nearest' });
  }
  const marked = () => [...out.querySelectorAll('.item')].findIndex((b) => b.getAttribute('aria-selected') === 'true');
  function openPalette(text = '') {
    closeMenu(); hold();
    pal.hidden = false; openBtn.setAttribute('aria-expanded', 'true');
    input.value = text; input.focus(); input.setSelectionRange(text.length, text.length);
    out.replaceChildren(); results();
  }
  function closePalette(restore = true) {
    if (pal.hidden) return;
    turn++; pal.hidden = true; openBtn.setAttribute('aria-expanded', 'false');
    if (restore) release(); else back = null;
  }
  const take = (b) => { if (b) { closePalette(); b._it.run(); } };
  openBtn.addEventListener('mousedown', (e) => e.preventDefault());
  openBtn.addEventListener('click', () => openPalette());
  input.addEventListener('input', results);
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') mark(marked() + 1); else if (e.key === 'ArrowUp') mark(marked() - 1);
    else if (e.key === 'Enter') take(out.querySelectorAll('.item')[marked()]); else if (e.key === 'Escape') closePalette(); else return;
    e.preventDefault();
  });
  out.addEventListener('mousedown', (e) => e.preventDefault());
  out.addEventListener('click', (e) => take(e.target.closest('.item')));
  addEventListener('pointerdown', (e) => { if (!pal.contains(e.target)) closePalette(false); }, true);

  function refresh() { drawSettings(); sync(); }
  onLang(() => { drawBar(); refresh(); });
  drawBar();
  return { openMenu, openPalette, setPanel, showPanel, togglePanel, refresh, inside, item, showKey, keyOf, narrow, run: (id) => { const c = commands[id]; if (c && !c.off?.()) return c.run(); } };
};
