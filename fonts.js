// Czcionki dokumentu: gotowe zestawy, własne szablony i czcionki z plików użytkownika.
// Każdy krój wczytuje się dopiero, gdy jest potrzebny. Te same dane służą ekranowi, wydrukowi i PDF.
'use strict';
(() => {
  // Kroje z Google Fonts w vendor/fonts
  const GROUPS = {
    'Bez szeryfów': { Figtree: 'figtree', 'IBM Plex Sans': 'ibmplexsans', Inter: 'inter', Montserrat: 'montserrat', 'Noto Sans': 'notosans', Nunito: 'nunito', 'Source Sans 3': 'sourcesans3', 'Space Grotesk': 'spacegrotesk' },
    Szeryfowe: { 'EB Garamond': 'ebgaramond', Lora: 'lora', Merriweather: 'merriweather', 'Playfair Display': 'playfairdisplay' },
    Ozdobne: { 'Baloo 2': 'baloo2', Caveat: 'caveat' },
    'Stała szerokość': { 'Fira Code': 'firacode', 'IBM Plex Mono': 'ibmplexmono', 'JetBrains Mono': 'jetbrainsmono' },
  };
  const BUILT = Object.assign({}, ...Object.values(GROUPS));
  // Kolory są podane dla białej kartki. Pusty oznacza zwykły kolor dokumentu.
  const PARTS = ['cHead', 'cText', 'cLink', 'cLine'];
  const PLAIN = { cHead: '#161815', cText: '#161815', cLink: '#69366F', cLine: '#DCDDD6' };
  const PALETTES = [
    { name: 'Zwykłe', cHead: '', cText: '', cLink: '', cLine: '' },
    { name: 'Granat', cHead: '#1E3A5F', cText: '#1B2430', cLink: '#1D5FA8', cLine: '#7FA6D1' },
    { name: 'Morski', cHead: '#0F5257', cText: '#17211F', cLink: '#0B7A75', cLine: '#3BAFA6' },
    { name: 'Bordo', cHead: '#6B1F2E', cText: '#2A2220', cLink: '#9A3324', cLine: '#C9A227' },
    { name: 'Leśny', cHead: '#2F4F2F', cText: '#1F261E', cLink: '#35733A', cLine: '#9DB87A' },
    { name: 'GitHub', cHead: '#1F2328', cText: '#1F2328', cLink: '#0969DA', cLine: '#D1D9E0' },
    { name: 'Fiolet', cHead: '#5B2A86', cText: '#241E2B', cLink: '#B8226F', cLine: '#F2A03D' },
  ];
  const colors = (name) => { const { name: _, ...c } = PALETTES.find((p) => p.name === name); return c; };
  const SETS = [
    { id: 'domyslny', name: 'Domyślny', head: '', text: '', code: '', line: 1.65, weight: 700, ...colors('Zwykłe') },
    { id: 'profesjonalny', name: 'Profesjonalny', head: 'Figtree', text: 'Source Sans 3', code: 'JetBrains Mono', line: 1.6, weight: 700, ...colors('Granat') },
    { id: 'techniczny', name: 'Techniczny', head: 'IBM Plex Mono', text: 'IBM Plex Sans', code: 'IBM Plex Mono', line: 1.6, weight: 700, ...colors('Morski') },
    { id: 'ksiazkowy', name: 'Książkowy', head: 'Playfair Display', text: 'Lora', code: 'IBM Plex Mono', line: 1.75, weight: 700, ...colors('Bordo') },
    { id: 'rozrywkowy', name: 'Rozrywkowy', head: 'Baloo 2', text: 'Nunito', code: 'JetBrains Mono', line: 1.65, weight: 700, ...colors('Fiolet') },
    { id: 'programisty', name: 'Programisty', head: '', text: '', code: '', line: 1.5, weight: 600, look: 'github', ...colors('GitHub') },
  ];

  // ---------- Kolory ----------
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // GitHub ma własne kolory ciemnego motywu.
  const NIGHT = { '#1f2328': '#F0F6FC', '#0969da': '#4493F8', '#d1d9e0': '#3D444D' };
  // Na ciemnej kartce rozjaśniamy kolor, aż będzie czytelny. Odcień i nasycenie (HSL) zostają.
  function forDark(hex, need) {
    const c = rgb(hex).map((v) => v / 255), bg = rgb('#181C1A'), top = Math.max(...c), low = Math.min(...c), d = top - low;
    const l0 = (top + low) / 2, sat = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
    for (let l = l0; l < 1; l += 0.02) {
      const span = sat * (1 - Math.abs(2 * l - 1)), m = c.map((v) => Math.round(255 * (l - span / 2 + (d ? (v - low) / d : 0) * span)));
      if (contrast(m, bg) >= need) return `rgb(${m})`;
    }
    return '#fff';
  }
  const night = (v, part) => v && (NIGHT[v.toLowerCase()] || forDark(v, part === 'cLine' ? 3 : part === 'cText' ? 10 : 5.5));
  const hex = (c) => (c.startsWith('rgb') ? '#' + c.match(/\d+/g).map((n) => (+n).toString(16).padStart(2, '0')).join('') : c);
  const STYLES = ['normal', 'bold', 'italic', 'bolditalic'];

  // ---------- Odczyt pliku TTF/OTF ----------
  function parse(buf) {
    const v = new DataView(buf), sig = v.getUint32(0);
    if (sig !== 0x00010000 && sig !== 0x4F54544F && sig !== 0x74727565) throw new Error('Wybierz plik .ttf lub .otf.');
    const at = {};
    for (let i = 0, n = v.getUint16(4); i < n; i++) {
      const o = 12 + i * 16;
      at[String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))] = v.getUint32(o + 8);
    }
    const names = {};
    const nt = at.name, strings = nt + v.getUint16(nt + 4);
    for (let i = 0, n = v.getUint16(nt + 2); i < n; i++) {
      const o = nt + 6 + i * 12, id = v.getUint16(o + 6);
      if (v.getUint16(o) !== 3 || ![1, 16].includes(id) || (names[id] && v.getUint16(o + 4) !== 0x409)) continue;
      let t = '';
      for (let k = 0, len = v.getUint16(o + 8), p = strings + v.getUint16(o + 10); k < len; k += 2) t += String.fromCharCode(v.getUint16(p + k));
      names[id] = t;
    }
    // Zakresy znaków, które krój naprawdę ma
    const ranges = [], c = at.cmap;
    let best = 0, format = 0;
    for (let i = 0, n = v.getUint16(c + 2); i < n; i++) {
      const p = c + v.getUint32(c + 4 + i * 8 + 4), f = v.getUint16(p);
      if ((f === 4 || f === 12) && f > format) { best = p; format = f; }
    }
    if (format === 12) for (let i = 0, n = v.getUint32(best + 12); i < n; i++) ranges.push([v.getUint32(best + 16 + i * 12), v.getUint32(best + 20 + i * 12)]);
    if (format === 4) {
      const n = v.getUint16(best + 6) / 2;
      for (let i = 0; i < n; i++) ranges.push([v.getUint16(best + 16 + n * 2 + i * 2), v.getUint16(best + 14 + i * 2)]);
    }
    const unit = v.getUint16(at.head + 18), h = at.hhea;
    return {
      family: (names[16] || names[1] || 'Czcionka').trim(),
      weight: at['OS/2'] ? v.getUint16(at['OS/2'] + 4) : 400,
      italic: !!(v.getUint16(at.head + 44) & 2),
      variable: !!at.fvar,
      height: (v.getInt16(h + 4) - v.getInt16(h + 6) + v.getInt16(h + 8)) / unit,
      has: (cp) => ranges.some(([a, b]) => cp >= a && cp <= b),
    };
  }

  window.createFonts = ({ sheet, onchange }) => {
    const $ = (id) => document.getElementById(id);
    const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
    const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
    const okSet = (s) => s && typeof s.id === 'string' && typeof s.name === 'string' && ['head', 'text', 'code'].every((k) => typeof s[k] === 'string') && s.line >= 1 && s.line <= 3 && s.weight >= 100;
    let own = read('mdedit.fontSets', []), current = read('mdedit.fontSet', 'domyslny'), mine = [];
    own = Array.isArray(own) ? own.filter(okSet) : [];
    for (const s of own) for (const k of PARTS) if (!/^#[0-9a-f]{6}$/i.test(s[k] || '')) s[k] = '';
    const all = () => [...SETS, ...own];
    const find = (id) => all().find((s) => s.id === id) || SETS[0];

    // ---------- Wczytywanie ----------
    const loading = new Map(), waiting = new Map();
    window.mdFont = (name, files) => waiting.get(name)?.(files);
    const script = (name) => new Promise((ok, fail) => {
      waiting.set(name, ok);
      const s = document.createElement('script');
      s.src = `vendor/fonts/${BUILT[name]}.js`;
      s.onload = () => s.remove(); s.onerror = () => fail(new Error(name));
      document.head.append(s);
    });
    const css = (name) => (name ? `"MD ${name.replace(/["\\]/g, '')}"` : '');
    // Zwraca { files: { normal, bold… } jako ArrayBuffer, info } albo null, gdy kroju brakuje.
    function load(name) {
      if (!name) return Promise.resolve(null);
      if (!loading.has(name)) {
        loading.set(name, (async () => {
          let files;
          if (BUILT[name]) {
            files = Object.fromEntries(Object.entries(await script(name)).map(([k, b]) => [k, Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer]));
          } else files = (await mdDb('readonly', (s) => s.get('font:' + name)))?.files;
          if (!files?.normal) throw new Error(name);
          const info = parse(files.normal);
          await Promise.all(STYLES.filter((k) => files[k]).map(async (k) => {
            const f = new FontFace(css(name).slice(1, -1), files[k], { weight: info.variable ? '100 900' : k.startsWith('bold') ? '700' : '400', style: k.endsWith('italic') ? 'italic' : 'normal' });
            document.fonts.add(await f.load());
          }));
          return { files, info };
        })().catch((e) => { loading.delete(name); console.error(e); return null; }));
      }
      return loading.get(name);
    }
    const stack = (name, rest) => (name ? `${css(name)}, ${rest}` : rest);
    function dress(el, s) {
      const git = s.look === 'github', plain = git ? 'var(--gh-font)' : 'var(--font)';
      if (git) el.dataset.look = 'github'; else delete el.dataset.look;
      el.style.setProperty('--f-head', stack(s.head, plain));
      el.style.setProperty('--f-text', stack(s.text, plain));
      el.style.setProperty('--f-code', stack(s.code, git ? 'var(--gh-mono)' : 'var(--mono)'));
      el.style.setProperty('--f-line', s.line);
      el.style.setProperty('--f-weight', s.weight);
      for (const k of PARTS) {
        const v = s[k], name = k.slice(1).toLowerCase();
        for (const [m, c] of [['l', v], ['d', night(v, k)]]) {
          if (c) el.style.setProperty(`--${m}-${name}`, c); else el.style.removeProperty(`--${m}-${name}`);
        }
      }
    }
    let turn = 0;
    async function apply() {
      const my = ++turn, s = find(current), got = await Promise.all([s.head, s.text, s.code].map(load));
      if (my !== turn) return;
      dress(sheet, s); onchange();
      const lost = [s.head, s.text, s.code].filter((n, i) => n && !got[i]);
      if (lost.length) toast(t('Brakuje czcionki: {0}. Zamiast niej jest domyślna.', [...new Set(lost)].join(', ')), 9000);
    }
    function choose(id) { current = id; write('mdedit.fontSet', id); show(); return apply(); }

    // ---------- Lista zestawów ----------
    const box = $('fontBox'), rows = $('fontList'), button = $('fontNow');
    const parts = (s) => [...new Set([s.head, s.text, s.code].map((n, i) => n || (!s.look ? t('systemowa') : i < 2 ? 'Segoe UI' : 'Consolas')))].join(' · ');
    function show() {
      const now = find(current).id;
      button.lastElementChild.textContent = t(find(current).name);
      if (box.hidden) return;
      rows.replaceChildren(...all().map((s) => {
        const row = document.createElement('div'), b = document.createElement('button'), aa = document.createElement('span'), name = document.createElement('b'), sub = document.createElement('small');
        row.className = 'fontset'; b.type = 'button'; b.setAttribute('aria-pressed', s.id === now);
        aa.className = 'tile'; aa.textContent = 'Aa'; aa.setAttribute('aria-hidden', 'true');
        name.textContent = t(s.name); sub.textContent = parts(s); sub.title = parts(s);
        const dots = document.createElement('span');
        dots.className = 'dots'; dots.setAttribute('aria-hidden', 'true');
        dots.append(...['cHead', 'cLink', 'cLine'].map((k) => { const d = document.createElement('i'); d.style.background = s[k] || PLAIN[k]; return d; }));
        b.append(aa, name, sub, dots); b.addEventListener('click', () => choose(s.id)); row.append(b);
        dress(row, s); load(s.head || s.text);
        if (own.includes(s)) {
          const e = document.createElement('button');
          e.type = 'button'; e.className = 'ghost'; e.title = t('Zmień szablon „{0}”', s.name); e.setAttribute('aria-label', e.title);
          e.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-edit"/></svg>';
          e.addEventListener('click', () => edit(s)); row.append(e);
        }
        return row;
      }));
    }
    const open = (on) => { box.hidden = !on; button.setAttribute('aria-expanded', on); show(); };
    button.addEventListener('click', () => { open(box.hidden); rows.querySelector('[aria-pressed="true"]')?.focus(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); button.focus(); } });
    addEventListener('pointerdown', (e) => { if (!box.hidden && !box.contains(e.target) && !button.contains(e.target)) open(false); });
    $('fontNew').addEventListener('click', () => edit(null));

    // ---------- Własny szablon ----------
    const dlg = $('fontDlg'), pick = { head: $('fHead'), text: $('fText'), code: $('fCode') };
    const ink = { cHead: $('cHead'), cText: $('cText'), cLink: $('cLink'), cLine: $('cLine') };
    let editing = null, tint = {};
    function paint(c) {
      tint = Object.fromEntries(PARTS.map((k) => [k, c[k] || '']));
      for (const k of PARTS) ink[k].value = tint[k] || PLAIN[k];
      palettes.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', PARTS.every((k) => PALETTES[i][k].toLowerCase() === tint[k].toLowerCase())));
      const pale = [['cHead', t('nagłówki')], ['cText', t('tekst')], ['cLink', t('linki')]].filter(([k]) => tint[k] && contrast(rgb(tint[k]), [255, 255, 255]) < 4.5).map((x) => x[1]);
      $('cNote').textContent = pale.length ? t('Za jasny kolor, słabo czytelny na białej kartce: {0}.', pale.join(', ')) : ''; $('cNote').hidden = !pale.length;
    }
    const palettes = $('palettes');
    palettes.append(...PALETTES.map((p) => {
      const b = document.createElement('button');
      b.type = 'button'; b.append(...['cHead', 'cLink', 'cLine'].map((k) => { const d = document.createElement('i'); d.style.background = p[k] || PLAIN[k]; return d; }), t(p.name));
      onLang(() => { b.lastChild.data = t(p.name); });
      b.addEventListener('click', () => { paint(p); preview(); });
      return b;
    }));
    for (const k of PARTS) ink[k].addEventListener('input', () => paint({ ...tint, [k]: ink[k].value }));
    const value = () => ({ head: pick.head.value, text: pick.text.value, code: pick.code.value, line: +$('fLine').value, weight: $('fBold').checked ? ($('fGit').checked ? 600 : 700) : 400, look: $('fGit').checked ? 'github' : '', ...tint });
    const option = (n) => { const o = new Option(n, n); o.style.fontFamily = stack(n, 'var(--font)'); return o; };
    function options(s) {
      for (const k of Object.keys(pick)) {
        const groups = Object.entries(GROUPS).map(([g, f]) => [g, Object.keys(f)]);
        if (k === 'code') groups.unshift(groups.pop());
        if (mine.length) groups.unshift([t('Z plików'), [...mine]]);
        if (s[k] && !BUILT[s[k]] && !mine.includes(s[k])) groups.unshift([t('Brakująca'), [s[k]]]);
        pick[k].replaceChildren(new Option(t('Systemowa'), ''), ...groups.map(([g, names]) => { const o = document.createElement('optgroup'); o.label = t(g); o.append(...names.map(option)); return o; }));
        pick[k].value = s[k];
      }
    }
    // Nazwy na liście pokazujemy ich własnym pismem, więc przy pierwszym otwarciu listy wczytujemy wszystkie.
    const showcase = async () => { for (const n of [...mine, ...Object.keys(BUILT)]) await load(n); };
    for (const p of Object.values(pick)) for (const e of ['pointerdown', 'keydown']) p.addEventListener(e, showcase, { once: true });
    async function preview() {
      const s = value();
      for (const k of Object.keys(pick)) pick[k].style.fontFamily = stack(s[k], 'var(--font)');
      $('fLineNow').textContent = s.line.toLocaleString(locale(), { minimumFractionDigits: 2 });
      await Promise.all([s.head, s.text, s.code].map(load));
      dress($('fSample'), value());
    }
    function edit(s) {
      editing = s;
      const from = s || find(current);
      open(false);
      $('fontTitle').textContent = s ? t('Zmień szablon') : t('Nowy szablon');
      let n = 1;
      while (all().some((x) => x.name === `${t('Mój szablon')} ${n}`)) n++;
      $('fName').value = s ? s.name : `${t('Mój szablon')} ${n}`;
      options(from); paint(from); $('fLine').value = from.line; $('fBold').checked = from.weight >= 600; $('fGit').checked = from.look === 'github';
      $('fDelete').hidden = !s; $('fNote').hidden = true; dlg.returnValue = '';
      dlg.showModal(); $('fName').select(); preview();
    }
    dlg.addEventListener('input', preview);
    $('fDelete').addEventListener('click', () => dlg.close('delete'));
    $('fCancel').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => {
      const r = dlg.returnValue;
      if (r === 'delete' && editing) {
        own = own.filter((s) => s !== editing); write('mdedit.fontSets', own);
        if (current === editing.id) choose('domyslny');
      }
      if (r === 'ok') {
        const s = { id: editing?.id || 'w' + Date.now().toString(36), name: $('fName').value.trim() || t('Mój szablon'), ...value() };
        own = editing ? own.map((x) => (x === editing ? s : x)) : [...own, s];
        if (!write('mdedit.fontSets', own)) toast(t('Przeglądarka nie pozwala zapamiętać szablonu.'));
        choose(s.id);
      }
      button.focus();
    });
    // Czcionki z plików. Kilka plików jednej rodziny to jej odmiany.
    $('fAdd').addEventListener('click', () => { $('fFile').value = ''; $('fFile').click(); });
    $('fFile').addEventListener('change', async () => {
      const note = $('fNote');
      note.hidden = true;
      try {
        const got = new Map();
        for (const file of $('fFile').files) {
          const buf = await file.arrayBuffer(), info = parse(buf);
          if (BUILT[info.family]) info.family += ` (${t('z pliku')})`;
          if (!got.has(info.family)) got.set(info.family, []);
          got.get(info.family).push({ buf, ...info });
        }
        for (const [name, list] of got) {
          const files = {}, old = await mdDb('readonly', (s) => s.get('font:' + name));
          const near = (it, w) => list.filter((f) => f.italic === it && (w === 700 ? f.weight >= 600 : f.weight < 600)).sort((a, b) => Math.abs(a.weight - w) - Math.abs(b.weight - w))[0]?.buf;
          Object.assign(files, old?.files);
          [['normal', false, 400], ['bold', false, 700], ['italic', true, 400], ['bolditalic', true, 700]].forEach(([k, it, w]) => { const b = near(it, w); if (b) files[k] = b; });
          files.normal ||= list[0].buf;
          await mdDb('readwrite', (s) => s.put({ name, files }, 'font:' + name));
          loading.delete(name);
          if (!mine.includes(name)) mine.push(name);
        }
        const names = [...got.keys()];
        if (!names.length) return;
        const s = value();
        options({ ...s, text: names[0] });
        note.textContent = t('Dodano: {0}. Jest już wybrana dla tekstu, możesz ją też ustawić dla nagłówków lub kodu.', names.join(', ')); note.hidden = false;
        preview();
      } catch (e) { note.textContent = `${t('Nie udało się dodać czcionki.')} ${e?.message || ''}`; note.hidden = false; }
    });

    (async () => {
      try { mine = (await mdDb('readonly', (s) => s.getAllKeys())).filter((k) => String(k).startsWith('font:')).map((k) => k.slice(5)); } catch { /* bez własnych czcionek */ }
    })();
    show(); if (find(current) !== SETS[0]) apply().catch((e) => failed(t('Nie udało się wczytać czcionki.'))(e)); onLang(show);

    // Dane dla PDF
    return { async forPdf(dark) {
      const s = find(current), git = s.look === 'github';
      // Segoe UI nie wolno dołączać do pliku, więc w PDF zastępuje ją Noto Sans, też z listy czcionek GitHuba.
      const names = [s.head || (git ? 'Noto Sans' : ''), s.text || (git ? 'Noto Sans' : ''), s.code];
      const [head, text, code] = await Promise.all(names.map(load));
      const make = (name, f) => f && { name, ...f };
      return { look: s.look, head: make(names[0], head), text: make(names[1], text), code: make(s.code, code), line: s.line, bold: s.weight >= 600, dark, ...Object.fromEntries(PARTS.map((k) => [k, dark && s[k] ? hex(night(s[k], k)) : s[k]])) };
    } };
  };
})();
