// Okno edytora diagramów. Rysunek po lewej się klika, a zaznaczony element zmienia w panelu po prawej.
// Układ schematu robi Mermaid, więc nic nie trzeba ustawiać ręcznie.
'use strict';
window.createDiagramEditor = ({ svg, menu }) => {
  const $ = (id) => document.getElementById(id), dlg = $('dia'), canvas = $('diaCanvas'), stage = $('diaStage'), spots = $('diaSpots'), panel = $('diaPanel'), hint = $('diaHint');
  const view = stage.attachShadow({ mode: 'open' });
  const M = diagramModel;
  let model, pick = null, linking = null, past = [], future = [], lastKey = '', done = null, turn = 0, original = '', started = '';

  // ---------- Pomocnicze ----------
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#' + id); s.append(u); return s; };
  const button = (text, run, cls = 'btn') => el('button', { type: 'button', className: cls, onclick: run }, text);
  const small = (id, name, run, off) => { const b = el('button', { type: 'button', className: 'ghost', title: name, onclick: run, disabled: !!off }, icon(id)); b.setAttribute('aria-label', name); return b; };
  const labelled = (name, field) => el('label', {}, name, field);
  const choice = (name, list, now, run) => {
    const box = el('div', { className: 'seg dia-pick' });
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
    for (const [v, text, pic] of list) {
      const b = el('button', { type: 'button', title: text, onclick: () => run(v) });
      if (pic) { b.innerHTML = `<svg viewBox="0 0 28 18" aria-hidden="true">${pic}</svg>`; b.setAttribute('aria-label', text); } else b.textContent = text;
      b.setAttribute('aria-pressed', v === now); box.append(b);
    }
    return el('div', { className: 'dia-row' }, el('span', { textContent: name }), box);
  };
  const node = (id) => model.nodes.find((n) => n.id === id);
  const caption = (s) => s.replace(/\s+/g, ' ').trim() || t('(bez tekstu)');

  // ---------- Zmiany i cofanie ----------
  // Pisanie w jednym polu to jeden krok cofania. Rozpoznajemy je po kluczu.
  function edit(fn, key = '') {
    if (!key || key !== lastKey) past.push(JSON.stringify([model, pick]));
    lastKey = key; future = [];
    fn();
    if (key) draw(); else refresh();
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify([model, pick])); [model, pick] = JSON.parse(from.pop()); lastKey = ''; linking = null;
    refresh();
  }
  function refresh(focus = false) { side(); draw(); if (focus) { const f = panel.querySelector('[data-first]'); f?.focus(); f?.select?.(); } }
  function select(what, focus = true) { pick = what; lastKey = ''; refresh(focus); }

  // ---------- Schemat ----------
  const addNode = (props) => { const n = { id: M.freeId(model), text: '', open: '[', close: ']', ...props }; model.nodes.push(n); return n; };
  const insert = () => {
    edit(() => { const e = model.edges[pick.edge], n = addNode({ text: t('Nowy krok') }); renumber((k) => (k > pick.edge ? k + 1 : k)); model.edges.splice(pick.edge + 1, 0, { from: n.id, to: e.to, op: e.op, text: '' }); e.to = n.id; pick = { node: n.id }; });
    refresh(true);
  };
  const flip = (e) => edit(() => { [e.from, e.to] = [e.to, e.from]; });
  const next = () => {
    const from = pick?.node;
    edit(() => { const n = addNode({ text: t('Nowy krok') }); if (from) model.edges.push({ from, to: n.id, op: '-->', text: '' }); pick = { node: n.id }; });
    refresh(true);
  };
  // linkStyle wskazuje strzałki numerami od zera, więc po usunięciu lub wstawieniu strzałki numery trzeba przesunąć.
  const renumber = (fn) => {
    model.extra = model.extra.flatMap((l) => {
      const m = l.match(/^(linkStyle\s+)(\d+(?:\s*,\s*\d+)*)(\s.*)$/);
      if (!m) return [l];
      const list = m[2].split(',').map((x) => fn(+x)).filter((x) => x >= 0);
      return list.length ? [m[1] + list.join(',') + m[3]] : [];
    });
  };
  const cut = (i) => { model.edges.splice(i, 1); renumber((n) => (n === i ? -1 : n > i ? n - 1 : n)); };
  const removeNode = (id) => edit(() => {
    model.nodes = model.nodes.filter((n) => n.id !== id);
    for (let i = model.edges.length - 1; i >= 0; i--) if (model.edges[i].from === id || model.edges[i].to === id) cut(i);
    model.extra = model.extra.filter((l) => !new RegExp(`^(style|click)\\s+${id}\\s`).test(l)); pick = null;
  });
  const removeEdge = (i) => edit(() => { cut(i); pick = null; });
  const link = (to) => { const from = linking; linking = null; edit(() => { model.edges.push({ from, to, op: '-->', text: '' }); pick = { edge: model.edges.length - 1 }; }); refresh(true); };
  const FORMS = [
    ['[|]', () => t('Czynność'), '<rect x="2" y="3" width="24" height="12"/>'], ['(|)', () => t('Zaokrąglony'), '<rect x="2" y="3" width="24" height="12" rx="3.5"/>'],
    ['([|])', () => t('Początek lub koniec'), '<rect x="2" y="3" width="24" height="12" rx="6"/>'], ['{|}', () => t('Decyzja'), '<path d="M14 1 25 9 14 17 3 9z"/>'],
    ['[(|)]', () => t('Baza danych'), '<path d="M5 4.5v9c0 1.500 4 2.500 9 2.500s9-1 9-2.500v-9M5 4.500C5 3 9 2 14 2s9 1 9 2.500S19 7 14 7 5 6 5 4.500z"/>'], ['((|))', () => t('Koło'), '<circle cx="14" cy="9" r="7.500"/>'],
  ];
  const LINES = [['-->', () => t('Strzałka'), '<path d="M2 9h22M19 5l5 4-5 4"/>'], ['-.->', () => t('Przerywana'), '<path d="M2 9h22" stroke-dasharray="3 3"/><path d="M19 5l5 4-5 4"/>'], ['==>', () => t('Gruba'), '<path d="M2 9h21" stroke-width="3.500"/><path d="M19 4l6 5-6 5"/>'], ['---', () => t('Bez grotu'), '<path d="M2 9h24"/>']];
  const area = (value, set, key, name) => {
    const f = el('textarea', { className: 'field', rows: 2, value, spellcheck: true });
    f.dataset.first = '1'; f.setAttribute('aria-label', name);
    f.addEventListener('input', () => edit(() => set(f.value), key));
    return f;
  };
  function flowSide() {
    const n = pick?.node && node(pick.node), e = pick?.edge !== undefined && model.edges[pick.edge];
    if (n) {
      const f = area(n.text, (v) => { n.text = v; }, 'n' + n.id, t('Tekst'));
      f.addEventListener('keydown', (x) => { if (x.key === 'Enter' && !x.shiftKey && !x.isComposing) { x.preventDefault(); next(); } });
      const out = model.edges.map((x, i) => [x, i]).filter(([x]) => x.from === n.id);
      return [
        el('h3', { textContent: t('Krok') }), labelled(t('Tekst'), f),
        choice(t('Kształt'), FORMS.map(([v, name, pic]) => [v, name(), pic]), `${n.open}|${n.close}`, (v) => edit(() => { [n.open, n.close] = v.split('|'); })),
        el('div', { className: 'dia-acts' }, button(t('Dodaj następny krok'), next), button(t('Połącz z innym krokiem'), () => { linking = n.id; refresh(); hint.focus?.(); })),
        out.length && el('div', { className: 'dia-list' }, el('span', { textContent: t('Strzałki z tego kroku') }), ...out.map(([x, i]) => button(`→ ${caption(node(x.to)?.text || x.to)}${x.text ? ` (${caption(x.text)})` : ''}`, () => select({ edge: i }), 'item'))),
        button(t('Usuń krok'), () => removeNode(n.id), 'btn dia-del'),
      ];
    }
    if (e) {
      const steps = (key, name) => { const s = el('select', { className: 'field', onchange: () => edit(() => { e[key] = s.value; }) }, ...model.nodes.map((x) => el('option', { value: x.id, textContent: caption(x.text) }))); s.value = e[key]; return labelled(name, s); };
      return [
        el('h3', { textContent: t('Strzałka') }), labelled(t('Opis'), area(e.text, (v) => { e.text = v; }, 'e' + pick.edge, t('Opis'))),
        choice(t('Wygląd'), LINES.map(([v, name, pic]) => [v, name(), pic]), e.op, (v) => edit(() => { e.op = v; })),
        steps('from', t('Od')), steps('to', t('Do')),
        el('div', { className: 'dia-acts' }, button(t('Odwróć kierunek'), () => flip(e)),
          button(t('Wstaw krok pośrodku'), insert)),
        button(t('Usuń strzałkę'), () => removeEdge(pick.edge), 'btn dia-del'),
      ];
    }
    return [
      el('h3', { textContent: t('Schemat') }),
      choice(t('Kierunek'), [['LR', t('W prawo')], ['TD', t('W dół')]], model.dir, (v) => edit(() => { model.dir = v; })),
      el('div', { className: 'dia-acts' }, button(t('Dodaj osobny krok'), next)),
      el('p', { textContent: t('Kliknij krok lub strzałkę, żeby je zmienić.') }),
    ];
  }

  // ---------- Sekwencja i wykres kołowy: zwykłe listy ----------
  const move = (list, i, d) => edit(() => { [list[i], list[i + d]] = [list[i + d], list[i]]; });
  const input = (value, set, key, name) => { const f = el('input', { className: 'field', value, autocomplete: 'off', placeholder: name }); f.setAttribute('aria-label', name); f.addEventListener('input', () => edit(() => set(f.value), key)); return f; };
  const last = () => { const f = [...panel.querySelectorAll('[data-text]')].pop(); f?.focus(); f?.select(); };
  function sequenceSide() {
    const people = model.people.map((p, i) => el('div', { className: 'dia-line' }, input(p.name, (v) => { p.name = v; }, 'p' + p.id, t('Uczestnik {0}', i + 1)),
      small('i-x', t('Usuń uczestnika „{0}”', p.name), () => edit(() => { model.people.splice(i, 1); model.items = model.items.filter((x) => x.person !== p.id && x.from !== p.id && x.to !== p.id); }), model.people.length < 2)));
    const rows = model.items.map((x, i) => {
      if (x.person) return null;
      const up = model.items.slice(0, i).findLastIndex((y) => !y.person), down = model.items.findIndex((y, k) => k > i && !y.person), swap = (k) => () => edit(() => { [model.items[i], model.items[k]] = [model.items[k], model.items[i]]; });
      const tools = [small('i-up', t('Przesuń w górę'), swap(up), up < 0), small('i-dn', t('Przesuń w dół'), swap(down), down < 0), small('i-x', t('Usuń'), () => edit(() => model.items.splice(i, 1)))];
      if (x.raw) return el('div', { className: 'dia-line raw' }, el('code', { textContent: x.raw, title: t('Ten wiersz zmienisz w kodzie') }), ...tools);
      const who = (key, name) => { const s = el('select', { className: 'field', onchange: () => edit(() => { x[key] = s.value; }) }, ...model.people.map((p) => el('option', { value: p.id, textContent: caption(p.name) }))); s.value = x[key]; s.setAttribute('aria-label', name); return s; };
      const text = input(x.text, (v) => { x.text = v; }, 'm' + i, t('Treść')); text.dataset.text = '1';
      text.addEventListener('keydown', (k) => { if (k.key === 'Enter' && !k.isComposing) { k.preventDefault(); add(i); } });
      const reply = small('i-reply', t('Linia przerywana, np. odpowiedź'), () => edit(() => { x.op = x.op.startsWith('--') ? x.op.slice(1) : '-' + x.op; })); reply.setAttribute('aria-pressed', x.op.startsWith('--'));
      return el('div', { className: 'dia-msg' }, el('div', { className: 'dia-line' }, who('from', t('Od')), el('span', { textContent: '→' }), who('to', t('Do'))), el('div', { className: 'dia-line' }, text, /^(--?>>?|--?x|--?\))$/.test(x.op) && reply, ...tools));
    }).filter(Boolean);
    const add = (after = model.items.length - 1) => {
      const m = model.items.slice(0, after + 1).findLast((x) => x.from), [a, b] = model.people;
      edit(() => { model.items.splice(after + 1, 0, { from: m?.to || a.id, op: '->>', to: m?.from || (b || a).id, text: '' }); });
      const f = panel.querySelectorAll('[data-text]')[model.items.slice(0, after + 1).filter((x) => x.from).length]; f?.focus();
    };
    return [
      el('h3', { textContent: t('Uczestnicy') }), ...people, button(t('Dodaj uczestnika'), () => { edit(() => M.addPerson(model, t('Uczestnik {0}', model.people.length + 1))); const f = panel.querySelectorAll('.dia-line .field')[model.people.length - 1]; f?.focus(); f?.select(); }),
      el('h3', { textContent: t('Wiadomości') }), ...rows, el('button', { type: 'button', className: 'btn', textContent: t('Dodaj wiadomość'), onclick: () => add(), disabled: !model.people.length }),
    ];
  }
  function pieSide() {
    const add = () => { edit(() => model.parts.push({ name: t('Część {0}', model.parts.length + 1), value: '10' })); last(); };
    return [
      el('h3', { textContent: t('Wykres kołowy') }), labelled(t('Tytuł'), input(model.title, (v) => { model.title = v; }, 'title', t('Tytuł'))),
      ...model.parts.map((p, i) => {
        const name = input(p.name, (v) => { p.name = v; }, 'a' + i, t('Nazwa')), value = input(p.value, (v) => { p.value = v; }, 'v' + i, t('Wartość'));
        name.dataset.text = '1'; value.inputMode = 'decimal'; value.className += ' num';
        for (const f of [name, value]) f.addEventListener('keydown', (k) => { if (k.key === 'Enter' && !k.isComposing) { k.preventDefault(); add(); } });
        return el('div', { className: 'dia-line' }, name, value, small('i-up', t('Przesuń w górę'), () => move(model.parts, i, -1), !i), small('i-dn', t('Przesuń w dół'), () => move(model.parts, i, 1), i === model.parts.length - 1), small('i-x', t('Usuń'), () => edit(() => model.parts.splice(i, 1))));
      }),
      button(t('Dodaj część'), add),
      (() => { const c = el('input', { type: 'checkbox', checked: model.values, onchange: () => edit(() => { model.values = c.checked; }) }); return el('label', { className: 'check' }, c, ' ' + t('Pokaż wartości w legendzie')); })(),
    ];
  }
  function side() {
    const top = panel.scrollTop, name = document.activeElement?.closest?.('#diaPanel') && document.activeElement.getAttribute('aria-label');
    panel.replaceChildren(...{ flow: flowSide, sequence: sequenceSide, pie: pieSide }[model.kind]().filter(Boolean));
    panel.scrollTop = top;
    if (name) [...panel.querySelectorAll('[aria-label]')].find((n) => n.getAttribute('aria-label') === name && !n.disabled)?.focus();
    $('diaUndo').disabled = !past.length; $('diaRedo').disabled = !future.length;
    document.querySelectorAll('#diaKind button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === model.kind));
  }

  // ---------- Rysunek ----------
  async function draw() {
    $('diaUndo').disabled = !past.length; $('diaRedo').disabled = !future.length;
    const my = ++turn, got = await svg(M.write(model), document.documentElement.dataset.theme === 'dark');
    if (my !== turn || !dlg.open) return;
    hint.classList.toggle('bad', !!got.error);
    hint.textContent = got.error ? `${t('Błąd w diagramie')}: ${got.error.split('\n')[0]}` : linking ? t('Kliknij krok, do którego ma prowadzić strzałka. Esc anuluje.') : model.kind === 'flow' ? (pick?.node ? t('Enter dodaje następny krok, Shift+Enter nowy wiersz.') : '') : t('Enter dodaje następny wiersz.');
    if (got.error) return;
    view.innerHTML = `<style>:host{display:block}svg{display:block;width:100%;height:auto;max-width:none!important}</style>${DOMPurify.sanitize(got.svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['style'] })}`;
    const box = view.querySelector('svg'), [, , w, h] = box.getAttribute('viewBox').split(/[\s,]+/).map(Number);
    // Duży schemat zmniejsza się do okna, ale nie poniżej połowy. Dalej się przewija.
    const fit = Math.min(1, Math.max(0.5, Math.min((canvas.clientWidth - 64) / w, (canvas.clientHeight - 64) / h)));
    stage.parentElement.style.width = w * fit + 'px';
    place();
  }
  // Prawdziwe przyciski nad elementami rysunku, żeby działały też z klawiatury.
  function place() {
    const held = spots.contains(document.activeElement) && document.activeElement.dataset.spot;
    spots.replaceChildren();
    if (model.kind !== 'flow') return;
    const base = stage.getBoundingClientRect();
    const spot = (r, key, cls, name, run) => {
      const b = el('button', { type: 'button', className: cls, title: name, onclick: run });
      b.dataset.spot = key; b.setAttribute('aria-label', name);
      Object.assign(b.style, { left: r.left - base.left + 'px', top: r.top - base.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      spots.append(b); return b;
    };
    const seen = {}, groups = new Map([...view.querySelectorAll('.edgePaths [data-id]')].map((g) => [g.dataset.id, g])), texts = new Map([...view.querySelectorAll('.edgeLabel[data-id]')].map((g) => [g.dataset.id, g]));
    model.edges.forEach((e, i) => {
      const pair = `${e.from}_${e.to}`, id = `L_${pair}_${seen[pair] = (seen[pair] ?? -1) + 1}`, line = groups.get(id)?.querySelector('path');
      if (!line) return;
      let r = texts.get(id)?.getBoundingClientRect();
      if (!r?.width) { const p = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()); r = { left: p.x - 11, top: p.y - 11, width: 22, height: 22 }; }
      const b = spot(r, 'e' + i, 'edge' + (e.text ? '' : ' bare'), t('Strzałka: {0} → {1}', caption(node(e.from)?.text || ''), caption(node(e.to)?.text || '')), () => select({ edge: i }));
      b.setAttribute('aria-pressed', pick?.edge === i); b.disabled = !!linking;
    });
    for (const g of view.querySelectorAll('.nodes [data-id]')) {
      const n = node(g.dataset.id);
      if (!n) continue;
      const r = g.getBoundingClientRect(), b = spot(r, 'n' + n.id, 'step', caption(n.text), () => (linking ? link(n.id) : select({ node: n.id })));
      b.setAttribute('aria-pressed', pick?.node === n.id);
      if (pick?.node === n.id && !linking) {
        // Na rogu, żeby nie zasłaniał strzałek ani ich opisów.
        const at = { left: r.right - 11, top: r.bottom - 11 };
        spot({ ...at, width: 26, height: 26 }, 'plus', 'plus', t('Dodaj następny krok'), next).append(icon('i-plus'));
      }
    }
    if (held) spots.querySelector(`[data-spot="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
    spots.querySelector('.step[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Prawy przycisk: najważniejsze polecenia dla elementu pod myszą.
  canvas.addEventListener('contextmenu', (e) => {
    if (e.shiftKey && e.button === 2) return;
    e.preventDefault();
    const key = e.target.closest('[data-spot]')?.dataset.spot || '', history = [{ label: t('Cofnij'), key: 'Ctrl+Z', enabled: !!past.length, run: () => step(past, future) }, { label: t('Ponów'), key: 'Ctrl+Y', enabled: !!future.length, run: () => step(future, past) }];
    const radio = (label, list, now, run) => ({ label, items: list.map(([v, name]) => ({ label: name, radio: true, check: v === now, run: () => run(v) })) });
    linking = null;
    let own = [];
    if (key[0] === 'n') {
      const n = node(key.slice(1));
      select({ node: n.id }, false);
      own = [{ label: t('Dodaj następny krok'), key: 'Enter', run: next }, { label: t('Połącz z innym krokiem'), run: () => { linking = n.id; refresh(); } }, radio(t('Kształt'), FORMS.map(([v, name]) => [v, name()]), `${n.open}|${n.close}`, (v) => edit(() => { [n.open, n.close] = v.split('|'); })), '-', { label: t('Usuń krok'), key: 'Delete', run: () => removeNode(n.id) }];
    } else if (key[0] === 'e') {
      const i = +key.slice(1), x = model.edges[i];
      select({ edge: i }, false);
      own = [{ label: t('Wstaw krok pośrodku'), run: insert }, { label: t('Odwróć kierunek'), run: () => flip(x) }, radio(t('Wygląd'), LINES.map(([v, name]) => [v, name()]), x.op, (v) => edit(() => { x.op = v; })), '-', { label: t('Usuń strzałkę'), key: 'Delete', run: () => removeEdge(i) }];
    } else if (model.kind === 'flow') {
      select(null, false);
      own = [{ label: t('Dodaj osobny krok'), run: next }, radio(t('Kierunek'), [['LR', t('W prawo')], ['TD', t('W dół')]], model.dir, (v) => edit(() => { model.dir = v; }))];
    }
    const r = e.target.getBoundingClientRect();
    menu([...own, ...(own.length ? ['-'] : []), ...history], e.button === 2 || e.ctrlKey ? { x: e.clientX, y: e.clientY } : { x: r.left, y: r.bottom + 4 });
  });

  // ---------- Okno ----------
  canvas.addEventListener('click', (e) => { if (!e.target.closest('button') && (pick || linking)) { linking = null; select(null, false); } });
  $('diaUndo').addEventListener('click', () => step(past, future));
  $('diaRedo').addEventListener('click', () => step(future, past));
  $('diaKind').addEventListener('click', (e) => { const k = e.target.closest('[data-kind]')?.dataset.kind; if (k && k !== model.kind) edit(() => { model = M.fresh[k](); pick = null; linking = null; }); });
  dlg.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) step(future, past); else step(past, future); }
    if (mod && e.key === 'Enter') { e.preventDefault(); close('ok'); }
    if (e.key === 'Delete' && spots.contains(e.target)) { e.preventDefault(); if (pick?.node) removeNode(pick.node); else if (pick) removeEdge(pick.edge); }
  });
  dlg.addEventListener('cancel', async (e) => {
    e.preventDefault();
    if (linking) { linking = null; refresh(); return; }
    leave();
  });
  // Zamknięcie bez zapisu pyta tylko wtedy, gdy coś zmieniono.
  async function leave() {
    if (M.write(model) === started || (await choose({ title: t('Zamknąć bez zapisywania?'), text: t('Zmiany w diagramie przepadną.'), buttons: [['ok', t('Zamknij bez zapisu')]], cancel: t('Wróć do edycji') }))) close('');
  }
  function close(how) {
    if (!dlg.open) return;
    const code = M.write(model);
    dlg.close(); view.replaceChildren(); spots.replaceChildren(); panel.replaceChildren(); turn++;
    done(how ? { code: code === started && original ? original : code, source: how === 'code' } : null);
  }
  $('diaCancel').addEventListener('click', leave); $('diaOk').addEventListener('click', () => close('ok')); $('diaCode').addEventListener('click', () => close('code'));
  new ResizeObserver(() => { if (dlg.open) draw(); }).observe(canvas);

  // Pusty kod oznacza nowy diagram. Zwraca { code, source: czy przejść do kodu } albo null.
  return {
    can: (code) => !!M.read(code),
    open(code = '') {
      model = (code && M.read(code)) || M.fresh.flow(); original = code; started = M.write(model);
      pick = null; linking = null; past = []; future = []; lastKey = '';
      $('diaKind').hidden = !!code; $('diaTitle').textContent = code ? t('Diagram') : t('Nowy diagram');
      if (!code) pick = { node: model.nodes[0].id };
      dlg.showModal(); refresh(true); canvas.scrollTo(0, 0);
      return new Promise((ok) => { done = ok; });
    },
  };
};
