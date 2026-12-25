// Warianty fragmentu do wyboru w menu pod prawym przyciskiem: rodzaj ramki, poziom nagłówka, rodzaj listy itd.
// Pracuje na kodzie jednego fragmentu, więc działa tak samo w kodzie i w dokumencie.
// variantsOf(kod, { row, col }) zwraca [{ label, options: [{ label, on, make }] }], a make() daje { text, shift, apart }.
// row to wiersz we fragmencie, col to numer kolumny tabeli, shift mówi, o ile wierszy przesunęła się treść.
'use strict';
(() => {
  const ITEM = /^( *)([-*+]|\d{1,9}[.)])( +|$)(\[[ xX]\](?: +|$))?(.*)$/;
  const width = (s) => s.match(/^ */)[0].length;
  const LANGS = [['bash', 'Bash'], ['powershell', 'PowerShell'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['python', 'Python'], ['json', 'JSON'], ['yaml', 'YAML'], ['html', 'HTML'], ['css', 'CSS'], ['sql', 'SQL'], ['csharp', 'C#'], ['cpp', 'C++'], ['java', 'Java']];

  function heading(body) {
    const atx = body.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*?))??(?:[ \t]+#+)?[ \t]*$/), lines = body.split('\n');
    const now = atx ? atx[1].length : /^ {0,3}=/.test(lines[lines.length - 1]) ? 1 : 2, text = atx ? atx[2] || '' : lines.slice(0, -1).map((l) => l.trim()).join(' ');
    // Znak, który na początku akapitu zrobiłby z niego listę albo cytat, dostaje ukośnik.
    const plain = text.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2').replace(/^([-+*](?=\s|$)|>|#{1,6}(?=\s|$))/, '\\$1');
    return { label: t('Poziom nagłówka'), options: [...[1, 2, 3, 4, 5, 6].map((n) => ({ label: t('Nagłówek {0}', n), on: n === now, make: () => ({ text: '#'.repeat(n) + ' ' + text }) })), ...(text ? [{ label: t('Zwykły tekst'), on: false, make: () => ({ text: plain, apart: true }) }] : [])] };
  }
  function quote(body) {
    const lines = body.split('\n'), m = lines[0].match(/^ {0,3}> ?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*$/), now = m ? m[1] : '';
    const rest = m ? lines.slice(1) : lines;
    const kinds = [['NOTE', t('Uwaga')], ['TIP', t('Wskazówka')], ['IMPORTANT', t('Ważne')], ['WARNING', t('Ostrzeżenie')], ['CAUTION', t('Niebezpieczeństwo')], ['', t('Zwykły cytat')]];
    const make = (kind) => () => {
      if (kind) return { text: [`> [!${kind}]`, ...rest].join('\n'), shift: m ? 0 : 1 };
      const own = rest.slice(rest.findIndex((l) => !/^ {0,3}>?[ \t]*$/.test(l)));
      return { text: own.join('\n') || '>', shift: own.length - lines.length };
    };
    return { label: t('Rodzaj ramki'), options: kinds.map(([kind, label]) => ({ label, on: kind === now, make: make(kind) })) };
  }
  function list(body, row) {
    const lines = body.split('\n');
    let r = Math.min(row, lines.length - 1);
    while (r >= 0 && !ITEM.test(lines[r])) r--;
    if (r < 0) return null;
    const m = lines[r].match(ITEM), at = m[1].length, sign = m[2].slice(-1);
    // Pozycje tej samej listy mają to samo wcięcie i ten sam znak.
    const scan = (d) => {
      let end = r;
      for (let i = r + d; i >= 0 && i < lines.length; i += d) {
        if (!lines[i].trim()) continue;
        const w = width(lines[i]), it = lines[i].match(ITEM);
        if (w < at || (w === at && it && it[2].slice(-1) !== sign)) break;
        if (d > 0 || (w === at && it)) end = i;
      }
      return end;
    };
    const first = scan(-1), last = scan(1), now = m[4] ? 'task' : /\d/.test(m[2]) ? 'ol' : 'ul';
    const make = (kind) => () => {
      let n = 1, old = 0, delta = 0;
      const out = lines.map((l, i) => {
        if (i < first || i > last || !l.trim()) return l;
        const it = width(l) === at && l.match(ITEM);
        if (!it) return width(l) >= at + old ? (delta < 0 ? l.slice(-delta) : ' '.repeat(delta) + l) : l;
        const mark = kind === 'ol' ? `${n++}.` : /\d/.test(it[2]) ? '-' : it[2], gap = it[3] || ' ';
        old = it[2].length + gap.length; delta = mark.length - it[2].length;
        return (it[1] + mark + gap + (kind === 'task' ? it[4] || '[ ] ' : '') + it[5]).trimEnd();
      });
      return { text: out.join('\n') };
    };
    return { label: t('Rodzaj listy'), options: [['ul', t('Lista punktowana')], ['ol', t('Lista numerowana')], ['task', t('Lista zadań')]].map(([kind, label]) => ({ label, on: kind === now, make: make(kind) })) };
  }
  function code(body) {
    const m = body.match(/^( {0,3}(`{3,}|~{3,}))[ \t]*(\S*)([^\n]*)/);
    if (!m) return null; // blok wcięty spacjami nie ma języka
    const same = (a, b) => a === b || (window.hljs?.getLanguage(a) && hljs.getLanguage(a) === hljs.getLanguage(b)), hit = LANGS.find(([id]) => same(id, m[3]));
    const make = (id) => () => ({ text: m[1] + id + (id ? m[4] : '') + body.slice(m[0].length) });
    return { label: t('Język kodu'), options: [{ label: t('Bez języka'), on: !m[3], make: make('') }, ...(m[3] && !hit ? [{ label: m[3], on: true, make: make(m[3]) }] : []), ...LANGS.map(([id, label]) => ({ label, on: hit?.[0] === id, make: make(id) }))] };
  }
  function flow(body) {
    const m = body.match(/^([^\n]*\n(?:[ \t]*(?:%%[^\n]*)?\n)*[ \t]*(?:flowchart|graph)[ \t]+)(TD|TB|LR|RL|BT)\b/);
    if (!m) return null;
    const now = m[2] === 'TB' ? 'TD' : m[2];
    return { label: t('Kierunek schematu'), options: [['TD', t('W dół')], ['LR', t('W prawo')], ['BT', t('W górę')], ['RL', t('W lewo')]].map(([dir, label]) => ({ label, on: dir === now, make: () => ({ text: m[1] + dir + body.slice(m[0].length) }) })) };
  }
  function column(body, col) {
    const lines = body.split('\n'), cells = lines[1].split('|'), from = cells[0].trim() ? 0 : 1, cell = cells[from + col];
    if (!/^\s*:?-+:?\s*$/.test(cell || '')) return null;
    const c = cell.trim(), now = /^:-*:$/.test(c) ? 'center' : c.endsWith(':') ? 'right' : 'left';
    const make = (a) => () => {
      const n = Math.max(3, c.length), rule = (a === 'center' ? ':' : '-') + '-'.repeat(n - 2) + (a === 'left' ? '-' : ':');
      return { text: [lines[0], cells.map((x, i) => (i === from + col ? x.replace(c, rule) : x)).join('|'), ...lines.slice(2)].join('\n') };
    };
    return { label: t('Wyrównanie kolumny'), options: [['left', t('Do lewej')], ['center', t('Do środka')], ['right', t('Do prawej')]].map(([a, label]) => ({ label, on: a === now, make: make(a) })) };
  }

  window.variantsOf = (body, { row = 0, col = -1 } = {}) => {
    const tok = marked.lexer(body).filter((x) => x.type !== 'space');
    if (tok.length !== 1) return [];
    const { type, lang = '' } = tok[0];
    const got = type === 'heading' ? heading(body) : type === 'blockquote' ? quote(body) : type === 'list' ? list(body, row)
      : type === 'code' ? (/^mermaid(\s|$)/.test(lang) ? flow(body) : code(body)) : type === 'table' && col >= 0 ? column(body, col) : null;
    return got ? [got] : [];
  };
  // Wiersz kodu, w którym zaczyna się n-ta pozycja listy, albo -1, gdy liczba pozycji się nie zgadza.
  window.variantsOf.itemRow = (body, n, all) => {
    let fence = '';
    const rows = [];
    body.split('\n').forEach((l, i) => {
      const f = l.match(/^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})/);
      if (fence) { if (f && f[1].startsWith(fence)) fence = ''; return; }
      if (ITEM.test(l)) rows.push(i);
      if (f) fence = f[1];
    });
    return rows.length === all ? rows[n] : -1;
  };
})();
