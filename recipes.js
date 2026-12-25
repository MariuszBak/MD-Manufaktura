// Panel przepisów: gotowe sekcje do wstawienia i własne fragmenty użytkownika.
// Treść jest w lang/recipes.js, a miejsce wstawienia wybiera `insert` w app.js.
'use strict';
window.createRecipes = ({ store, menu, insert, tocOf, picked }) => {
  const $ = (id) => document.getElementById(id), list = $('recList'), search = $('recFind');
  const LICENSES = [
    ['mit', 'MIT', 'https://choosealicense.com/licenses/mit/'], ['apache', 'Apache 2.0', 'https://choosealicense.com/licenses/apache-2.0/'],
    ['gpl', 'GPL 3.0', 'https://choosealicense.com/licenses/gpl-3.0/'], ['bsd', 'BSD 3-Clause', 'https://choosealicense.com/licenses/bsd-3-clause/'],
    ['cc', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ];
  const day = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };
  const fence = (m) => '```mermaid\n' + diagramModel.write(m) + '\n```';
  const askTitle = () => form({ title: t('Strona tytułowa'), ok: t('Wstaw'), fields: [{ id: 'name', label: t('Nazwa'), value: '', need: true }, { id: 'about', label: t('Opis w jednym zdaniu'), value: '', need: true }] });
  async function askLicense() {
    const got = await form({
      title: t('Licencja'), ok: t('Wstaw'), note: t('Pełną treść licencji umieść w osobnym pliku LICENSE.'),
      fields: [{ id: 'kind', label: t('Rodzaj'), value: 'mit', options: [...LICENSES.map(([id, name]) => [id, name]), ['none', t('Wszelkie prawa zastrzeżone')]] }, { id: 'who', label: t('Imię i nazwisko lub firma'), value: store.get('mdedit.author') || '', need: true }, { id: 'year', label: t('Rok'), value: String(new Date().getFullYear()), need: true }],
    });
    if (!got) return null;
    store.set('mdedit.author', got.who);
    const [, label, url] = LICENSES.find(([id]) => id === got.kind) || [];
    return { ...got, label, url };
  }
  const askNote = () => form({
    title: t('Ramka z uwagą'), ok: t('Wstaw'),
    fields: [{ id: 'kind', label: t('Rodzaj'), value: 'NOTE', options: [['NOTE', t('Uwaga')], ['TIP', t('Wskazówka')], ['IMPORTANT', t('Ważne')], ['WARNING', t('Ostrzeżenie')], ['CAUTION', t('Niebezpieczeństwo')]] }, { id: 'text', label: t('Tekst'), value: '', area: true, need: true }],
  });
  async function askBadges() {
    const got = await form({
      title: t('Plakietki'), ok: t('Wstaw'), note: t('Z repozytorium plakietki aktualizują się same. Wersja i licencja z tego okna są wtedy pomijane.'),
      fields: [{ id: 'repo', label: t('Repozytorium na GitHubie (nieobowiązkowe)'), value: '' }, { id: 'version', label: t('Wersja'), value: '1.0' }, { id: 'license', label: t('Licencja'), value: 'MIT' }],
    });
    if (!got) return null;
    // Pasuje sam zapis właściciel/projekt i cały adres.
    const m = got.repo.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').match(/^([\w.-]+)\/([\w.-]+?)(\.git)?([/?#].*)?$/);
    if (got.repo && !m) { toast(t('Nie rozpoznaję repozytorium. Wpisz je jako właściciel/projekt.')); return null; }
    if (!m && !got.version && !got.license) return null;
    return { ...got, repo: m ? `${m[1]}/${m[2]}` : '' };
  }
  const SHIELDS = 'https://img.shields.io/', part = (s) => encodeURIComponent(s.replace(/-/g, '--').replace(/_/g, '__')).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'));
  const label = (s) => s.replace(/[[\]\\]/g, '\\$&');
  function badges(v) {
    const [version, license, changed] = RECIPES[lang()].badges, home = `https://github.com/${v.repo}`;
    const fixed = (name, value) => value && `![${label(`${name} ${value}`)}](${SHIELDS}badge/${part(name.toLowerCase())}-${part(value)}-6C3A78)`;
    const live = (name, kind, page) => `[![${name}](${SHIELDS}github/${kind}/${v.repo}?label=${encodeURIComponent(name.toLowerCase())}&color=6C3A78)](${home}${page})`;
    return (v.repo ? [live(version, 'v/release', '/releases'), live(license, 'license', ''), live(changed, 'last-commit', '/commits')] : [fixed(version, v.version), fixed(license, v.license)]).filter(Boolean).join(' ');
  }
  // where: 'top' na początku dokumentu, 'new' jako osobny dokument, gdy w bieżącym coś już jest.
  const groups = () => [
    { id: 'start', name: t('Początek'), items: [
      { id: 'title', name: t('Strona tytułowa'), note: t('nazwa, opis i plakietki'), icon: 'title', ask: askTitle, where: 'top' },
      { id: 'badges', name: t('Plakietki'), note: t('wersja, licencja, ostatnia zmiana'), icon: 'badge', ask: askBadges, text: badges },
      { id: 'toc', name: t('Spis treści'), note: t('z nagłówków dokumentu'), icon: 'toc', run: (title) => tocOf(title) },
      { id: 'about', name: t('O projekcie i funkcje'), note: t('co to jest i co potrafi'), icon: 'info' }] },
    { id: 'project', name: t('Projekt'), items: [
      { id: 'install', name: t('Instalacja'), note: t('wymagania i kroki'), icon: 'install' }, { id: 'usage', name: t('Użycie'), note: t('przykład z kodem'), icon: 'usage' },
      { id: 'config', name: t('Konfiguracja'), note: t('tabela ustawień'), icon: 'config' }, { id: 'contribute', name: t('Współpraca'), note: t('jak zgłosić błąd lub zmianę'), icon: 'people' },
      { id: 'license', name: t('Licencja'), note: t('MIT, Apache, GPL i inne'), icon: 'law', ask: askLicense }, { id: 'authors', name: t('Autorzy i kontakt'), note: t('osoby, adres, podziękowania'), icon: 'mail' }] },
    { id: 'visual', name: t('Wykresy i ramki'), items: [
      { id: 'pie', name: t('Wykres kołowy'), note: t('udziały w procentach'), icon: 'pie', text: () => fence(diagramModel.fresh.pie()) }, { id: 'flow', name: t('Schemat blokowy'), note: t('kroki i decyzje'), icon: 'flow', text: () => fence(diagramModel.fresh.flow()) },
      { id: 'gantt', name: t('Harmonogram'), note: t('zadania na osi czasu'), icon: 'gantt' },
      { id: 'note', name: t('Ramka z uwagą'), note: t('wskazówka lub ostrzeżenie'), icon: 'note', ask: askNote, text: (v) => `> [!${v.kind}]\n${v.text.replace(/^/gm, '> ')}` }] },
    { id: 'docs', name: t('Dokumenty'), items: [
      { id: 'meeting', name: t('Notatka ze spotkania'), note: t('ustalenia i zadania'), icon: 'meeting', where: 'new' }, { id: 'changelog', name: t('Historia zmian'), note: t('co nowego w wersjach'), icon: 'history', where: 'new' },
      { id: 'decision', name: t('Opis decyzji'), note: t('możliwości, wybór i skutki'), icon: 'decision', where: 'new' }] },
  ];
  const parse = (k) => { try { const v = JSON.parse(store.get(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const mine = () => parse('mdedit.recipes').filter((r) => r && typeof r.name === 'string' && typeof r.text === 'string');
  const keep = (all) => { const ok = store.set('mdedit.recipes', JSON.stringify(all)); if (!ok) toast(t('Nie udało się zapisać przepisu.')); draw(); return ok; };

  async function use(r) {
    if (r.own) { insert(r.text); return; }
    const texts = RECIPES[lang()], got = r.ask ? await r.ask() : {};
    if (!got) return;
    if (r.run) { r.run(texts.toc); return; }
    const text = r.text ?? texts[r.id];
    insert(typeof text === 'function' ? text(got, day()) : text, r.where);
  }
  async function save() {
    const text = picked().trim();
    if (!text) { toast(t('Najpierw zaznacz fragment dokumentu, który ma być przepisem.')); return; }
    const first = text.split('\n')[0].replace(/^[#>\s*+-]+/, '').replace(/[*_`[\]]/g, '').slice(0, 40).trim();
    const got = await choose({ title: t('Nazwa przepisu'), text: t('Znajdziesz go w kategorii „Moje”.'), input: first, buttons: [['ok', t('Zapisz')]] });
    if (!got) return;
    if (!got.value) { toast(t('Nazwa nie może być pusta.')); return; }
    if (keep([...mine(), { id: Date.now().toString(36), name: got.value, text }])) toast(t('Zapisano przepis „{0}”.', got.value), 4000);
  }
  async function rename(r) {
    const got = await choose({ title: t('Nazwa przepisu'), input: r.name, buttons: [['ok', t('Zapisz')]] });
    if (got?.value) keep(mine().map((x) => (x.id === r.id ? { ...x, name: got.value } : x)));
  }
  async function remove(r) {
    if (await choose({ title: t('Usunąć przepis „{0}”?', r.name), text: t('Dokumenty, w których go użyto, zostaną bez zmian.'), buttons: [['ok', t('Usuń')]] })) keep(mine().filter((x) => x.id !== r.id));
  }
  const options = (r, at) => menu([{ label: t('Wstaw'), run: () => use(r) }, ...(r.own ? [{ label: t('Zmień nazwę…'), run: () => rename(r) }, { label: t('Usuń…'), run: () => remove(r) }] : [])], at);

  // ---------- Lista ----------
  const plain = (s) => s.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
  const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const icon = (id) => { const s = el('span', 'rec-i'); s.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`; return s; };
  function draw() {
    const q = plain(search.value).split(/\s+/).filter(Boolean), shut = parse('mdedit.recipesShut'), own = mine();
    const all = [...groups(), ...(own.length ? [{ id: 'own', name: t('Moje'), items: own.map((r) => ({ ...r, own: true, icon: 'own', note: r.text.replace(/\s+/g, ' ').slice(0, 60) })) }] : [])];
    const out = all.flatMap((g) => {
      const items = g.items.filter((r) => { const s = plain(`${r.name} ${r.note} ${g.name}`); return q.every((w) => s.includes(w)); });
      if (!items.length) return [];
      const open = q.length > 0 || !shut.includes(g.id), head = el('button', 'rec-h', g.name), box = el('div', 'rec-g');
      head.type = 'button'; head.dataset.group = g.id; head.setAttribute('aria-expanded', open); head.prepend(icon('i-dn').firstChild);
      box.hidden = !open; box.setAttribute('role', 'group'); box.setAttribute('aria-label', g.name);
      box.append(...items.map((r) => {
        const row = el('div', 'rec-row'), b = el('button', 'rec'), text = el('span', 'rec-t', r.name);
        b.type = 'button'; b._r = r; b.dataset.recipe = r.id; text.append(el('small', '', r.note)); b.append(icon('i-r-' + r.icon), text); row.append(b);
        if (r.own) { const m = el('button', 'ghost'); m.type = 'button'; m._more = r; m.title = t('Zmień lub usuń'); m.setAttribute('aria-label', `${t('Zmień lub usuń')}: ${r.name}`); m.append(icon('i-more').firstChild); row.append(m); }
        return row;
      }));
      return [head, box];
    });
    if (!out.length) out.push(el('p', '', t('Nic nie pasuje.')));
    list.replaceChildren(...out);
  }
  // Kliknięcie nie zabiera kursora z dokumentu, bo od niego zależy miejsce wstawienia.
  list.addEventListener('mousedown', (e) => e.preventDefault());
  $('recNew').addEventListener('mousedown', (e) => e.preventDefault());
  $('recNew').addEventListener('click', save);
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('.rec')?.focus(); }
    if (e.key === 'Enter') { e.preventDefault(); list.querySelector('.rec')?.click(); }
    if (e.key === 'Escape' && search.value) { e.preventDefault(); search.value = ''; draw(); }
  });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b._r) use(b._r).catch((x) => failed(t('Nie udało się wstawić przepisu.'))(x));
    else if (b._more) { const r = b.getBoundingClientRect(); options(b._more, { x: r.left, y: r.bottom + 3 }); } else {
      const shut = parse('mdedit.recipesShut'), g = b.dataset.group;
      if (search.value.trim()) return;
      store.set('mdedit.recipesShut', JSON.stringify(shut.includes(g) ? shut.filter((x) => x !== g) : [...shut, g])); draw();
      list.querySelector(`[data-group="${g}"]`)?.focus();
    }
  });
  list.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.rec-row')?.firstChild;
    if (!b) return;
    e.preventDefault(); const r = b.getBoundingClientRect(); options(b._r, e.button === 2 || e.ctrlKey ? { x: e.clientX, y: e.clientY } : { x: r.left + 20, y: r.bottom });
  });
  list.addEventListener('keydown', (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!d) return;
    const all = [...list.querySelectorAll('.rec-h,.rec')].filter((b) => b.getClientRects().length), i = all.indexOf(document.activeElement);
    e.preventDefault(); if (i + d < 0) search.focus(); else all[i + d]?.focus();
  });
  onLang(draw); draw();
  return { save, focus: () => search.focus() };
};
