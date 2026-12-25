// Zamienia podgląd (oczyszczony HTML) na PDF z prawdziwym tekstem.
(() => {
  'use strict';
  const PAGE_W = 595.28, MARGIN = 48, CONTENT_W = PAGE_W - 2 * MARGIN, MAX_IMG_H = 680;
  // Znaki spoza Roboto (strzałki, symbole) rysujemy czcionką DejaVu Sans Mono.
  const OUTSIDE = /[^\u0000-\u052F\u1E00-\u1EFF\u2010-\u2027\u2030-\u203A\u20AC\u2116\u2122\u2212]+/g;
  const EMOJI = /[\u{1F000}-\u{1FAFF}]/u;
  const H_SIZE = { H1: 22, H2: 17, H3: 14, H4: 12, H5: 11, H6: 11 };
  // Wysokość wiersza podajemy względem stopnia pisma, bo każdy krój ma inną własną wysokość.
  const HEIGHT = { Roboto: 1.172, Mono: 1.164 };
  const GH_SIZE = { H1: 21, H2: 15.75, H3: 13, H4: 10.5, H5: 9.2, H6: 9 };
  // Kolory kartki takie jak zmienne --p-* w styles.css
  const PAPER = {
    light: { bg: '', text: '#161815', grey: '#595959', line: '#DCDDD6', soft: '#F8F8F5', code: '#EFF0E9', link: '#69366F' },
    dark: { bg: '#181C1A', text: '#E9ECE6', grey: '#A6ACA3', line: '#343A36', soft: '#202522', code: '#2A302C', link: '#D9AEE4' },
    gitLight: { bg: '', text: '#1F2328', grey: '#59636E', line: '#D1D9E0', soft: '#F6F8FA', code: '#F0F1F3', link: '#0969DA' },
    gitDark: { bg: '#0D1117', text: '#F0F6FC', grey: '#9198A1', line: '#3D444D', soft: '#151B23', code: '#1F232A', link: '#4493F8' },
  };
  const paper = () => PAPER[use.look === 'github' ? (use.dark ? 'gitDark' : 'gitLight') : use.dark ? 'dark' : 'light'];
  // Ramki z uwagą: [tytuł, kolor, kolor na ciemnej kartce]. Te same kolory są w styles.css.
  const ALERTS = { NOTE: ['Uwaga', '#0969DA', '#4493F8'], TIP: ['Wskazówka', '#1A7F37', '#3FB950'], IMPORTANT: ['Ważne', '#8250DF', '#AB7DF8'], WARNING: ['Ostrzeżenie', '#9A6700', '#D29922'], CAUTION: ['Niebezpieczeństwo', '#CF222E', '#F85149'] };
  const alertColor = (el) => ALERTS[el.dataset.alert][use.dark ? 2 : 1];
  // Kolory składni: [klasy highlight.js, zwykły kolor, kolor w układzie GitHuba, kolor na ciemnej kartce]
  const SYNTAX = [
    [/hljs-(keyword|type|template-tag|template-variable|doctag)\b/, '#D73A49', '#CF222E', '#FF7B72'],
    [/hljs-(title|section)\b/, '#6F42C1', '#6639BA', '#D2A8FF'],
    [/hljs-(attr|attribute|literal|meta|number|operator|variable|selector-(attr|class|id))\b/, '#005CC5', '#0550AE', '#79C0FF'],
    [/hljs-(string|regexp)\b/, '#032F62', '#0A3069', '#A5D6FF'],
    [/hljs-(built_in|symbol)\b/, '#B34700', '#953800', '#FFA657'],
    [/hljs-(comment|code|formula)\b/, '#6A737D', '#59636E', '#9198A1'],
    [/hljs-(name|quote|selector-tag|selector-pseudo)\b/, '#22863A', '#116329', '#7EE787'],
  ];
  const READY = new Map(); // czcionki już przekazane do pdfmake
  const hasRoboto = (c) => c.search(OUTSIDE) < 0;

  let loading, Z = 1, use = {}; // Z: skala treści, use: czcionki zestawu
  const script = (src) => new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error(t('Nie udało się wczytać {0}', src)));
    document.head.append(s);
  });
  function load() {
    loading ||= (async () => {
      await script('vendor/pdfmake.js');
      await script('vendor/pdfmake-roboto.js');
      await script('vendor/pdfmake-mono.js');
      const mono = 'DejaVuSansMono.ttf';
      window.pdfMake.addFonts({
        Roboto: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf', italics: 'Roboto-Italic.ttf', bolditalics: 'Roboto-MediumItalic.ttf' },
        Mono: { normal: mono, bold: mono, italics: mono, bolditalics: mono },
      });
    })().catch((e) => { loading = null; throw e; });
    return loading;
  }

  // Diagram ma dwa obrazy, dla jasnej i ciemnej kartki.
  const hiddenTone = (el) => !!el.dataset.tone && el.dataset.tone !== (use.dark ? 'dark' : 'light');

  // Obraz -> PNG. Zwraca null, gdy serwer nie pozwala go odczytać.
  const readImage = (el) => new Promise((ok) => {
    if (!el.getAttribute('src')) { ok(null); return; }
    const img = new Image();
    const timer = setTimeout(() => ok(null), 15000);
    const done = (v) => { clearTimeout(timer); ok(v); };
    if (!/^(data|blob):/.test(el.src)) img.crossOrigin = 'anonymous';
    img.onerror = () => done(null);
    img.onload = () => {
      try {
        const w = img.naturalWidth || 300, h = img.naturalHeight || 150;
        const k = Math.min(el.dataset.tone ? 3 : h <= 64 ? 4 : 1, 2400 / Math.max(w, h)); // diagramy i plakietki powiększamy, żeby były ostre
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const attr = el.getAttribute('width') || '';
        const shown = /^\d+(px)?$/.test(attr) && parseInt(attr, 10) ? parseInt(attr, 10) : w;
        done({ data: c.toDataURL('image/png'), w: shown * 0.75, h: (shown * h / w) * 0.75 });
      } catch { done(null); }
    };
    img.src = el.src;
  });

  function build(root, images) {
    const git = use.look === 'github', { grey: GREY, line: LINE, soft: SOFT, code: CODE_BG, link: LINK } = paper();
    const TEXT = use.text?.name || 'Roboto', HEAD = use.head?.name || 'Roboto', CODE = use.code?.name || 'Mono', LINE_H = 1.465 * (use.line || 1.65) / 1.65;
    const anchors = new Set([...root.querySelectorAll('[id]')].map((e) => e.id));

    function runs(text, st) {
      const own = [use.head, use.text, use.code].find((f) => f && f.name === st.font);
      if (own) {
        // Znaki, których krój nie ma, bierzemy z Roboto albo DejaVu.
        const out = [];
        for (const c of text) {
          const font = /\s/.test(c) ? out[out.length - 1]?.font || own.name : own.info.has(c.codePointAt(0)) ? own.name : hasRoboto(c) ? 'Roboto' : 'Mono';
          if (/[\uFE0F\u200D]/.test(c)) continue;
          if (out.length && out[out.length - 1].font === font) out[out.length - 1].text += c;
          else out.push({ text: c, ...st, font, ...(st.lineHeight && { lineHeight: st.lineHeight * HEIGHT[st.font] / HEIGHT[font] }) });
        }
        return out;
      }
      if (st.font && st.font !== 'Roboto') return [{ text, ...st }];
      const out = [];
      let at = 0;
      for (const m of text.matchAll(OUTSIDE)) {
        if (m.index > at) out.push({ text: text.slice(at, m.index), ...st });
        const t = m[0].replace(/[\uFE0F\u200D]/g, '');
        if (t) out.push({ text: t, ...st, font: 'Mono' });
        at = m.index + m[0].length;
      }
      if (at < text.length) out.push({ text: text.slice(at), ...st });
      return out;
    }

    const INLINE = new Set('A ABBR B BR CITE CODE DEL EM FONT I IMG INPUT INS KBD LABEL MARK Q S SAMP SMALL SPAN STRIKE STRONG SUB SUP TIME U VAR'.split(' '));
    const isInline = (n) => n.nodeType === 3 || (n.nodeType === 1 && INLINE.has(n.tagName));

    function style(el, st) {
      const deco = (d) => ({ ...st, decoration: [...new Set([...(st.decoration || []), d])] });
      switch (el.tagName) {
        case 'STRONG': case 'B': return { ...st, bold: true };
        case 'EM': case 'I': case 'CITE': case 'VAR': return { ...st, italics: true };
        case 'DEL': case 'S': case 'STRIKE': return deco('lineThrough');
        case 'U': case 'INS': return deco('underline');
        case 'MARK': return { ...st, background: '#fff3a3', color: '#161815' };
        case 'SUB': return { ...st, sub: true };
        case 'SUP': return { ...st, sup: true };
        case 'CODE': case 'KBD': case 'SAMP': return { ...st, font: CODE, fontSize: (st.fontSize || 10.5 * Z) * 0.88, lineHeight: LINE_H / HEIGHT[CODE], background: CODE_BG };
        case 'A': {
          const href = el.getAttribute('href') || '';
          if (href.startsWith('#')) {
            let id = href.slice(1);
            try { id = decodeURIComponent(id); } catch { /* zostaje surowy */ }
            id = 'md-' + id; // przedrostek nadaje app.js
            return anchors.has(id) ? { ...st, color: use.cLink || LINK, linkToDestination: id } : st;
          }
          return /^(https?:|mailto:|tel:)/i.test(href) ? { ...st, color: use.cLink || LINK, link: href } : st;
        }
        default: return st;
      }
    }

    // Ciąg węzłów wierszowych -> akapity. Obrazy stają się osobnymi blokami, a małe (plakietki) stoją obok siebie.
    function paragraphs(nodes, st, width, props) {
      const out = [];
      let cur = [], space = true, row = null; // row: { item, used } otwartego rzędu małych obrazów
      const flush = () => {
        while (cur.length && !cur[cur.length - 1].text.trim()) cur.pop();
        if (cur.length) out.push({ text: cur, ...props });
        cur = []; space = true;
      };
      const walk = (n, s) => {
        if (n.nodeType === 3) {
          let t = n.data.replace(/[ \t\r\n]+/g, ' ');
          if (space) t = t.replace(/^ /, '');
          if (!t) return;
          space = t.endsWith(' ');
          cur.push(...runs(t, s));
        } else if (n.nodeType !== 1) return;
        else if (n.tagName === 'BR') { cur.push({ text: '\n' }); space = true; row = null; }
        else if (n.tagName === 'INPUT') { cur.push({ text: n.checked ? '☑ ' : '☐ ', font: 'Mono' }); space = true; }
        else if (n.tagName === 'IMG') {
          if (hiddenTone(n)) return;
          const im = images.get(n);
          if (!im) { cur.push(...runs(`[obraz: ${n.alt || 'bez opisu'}]`, { ...s, italics: true, color: GREY })); space = false; return; }
          flush();
          const k = Math.min(Z, width / im.w, MAX_IMG_H / im.h);
          const w = im.w * k, h = im.h * k, pic = { image: im.data, width: w, height: h, ...(s.link && { link: s.link }) };
          if (h > 48 * Z || n.dataset.tone) { out.push({ ...pic, margin: [0, 2, 0, 8], ...(n.dataset.tone && { alignment: 'center' }) }); return; }
          if (row && row.item === out[out.length - 1] && row.used + 4 + w <= width) { row.item.columns.push(pic); row.used += 4 + w; return; }
          row = { item: { columns: [pic], columnGap: 4, margin: [0, 2, 0, 8] }, used: w };
          out.push(row.item);
        } else { const s2 = style(n, s); n.childNodes.forEach((c) => walk(c, s2)); }
      };
      nodes.forEach((n) => walk(n, st));
      flush();
      return out;
    }

    function children(el, st, width, props = { margin: [0, 0, 0, 8] }) {
      const out = [];
      let line = [];
      const flush = () => { if (line.length) out.push(...paragraphs(line, st, width, props)); line = []; };
      for (const n of el.childNodes) {
        if (isInline(n)) line.push(n);
        else if (n.nodeType === 1) { flush(); out.push(...block(n, st, width, props)); }
      }
      flush();
      return out;
    }

    function table(el, st, width) {
      const rows = [...el.rows].filter((r) => r.cells.length);
      if (!rows.length) return [];
      const cols = Math.max(...rows.map((r) => [...r.cells].reduce((a, c) => a + c.colSpan, 0)));
      const len = Array(cols).fill(1);
      const grid = rows.map(() => Array(cols).fill(null));
      rows.forEach((r, y) => {
        let x = 0;
        for (const c of r.cells) {
          while (x < cols && grid[y][x]) x++;
          if (x >= cols) break;
          const cs = Math.min(c.colSpan, cols - x), rs = Math.min(c.rowSpan || 1, rows.length - y);
          const head = c.tagName === 'TH';
          if (cs === 1) len[x] = Math.max(len[x], c.textContent.trim().length);
          for (let dy = 0; dy < rs; dy++) for (let dx = 0; dx < cs; dx++) grid[y + dy][x + dx] = {};
          grid[y][x] = {
            stack: children(c, head ? { ...st, bold: true } : st, width / cols - 13, {}),
            alignment: c.getAttribute('align') || (head ? 'center' : 'left'),
            ...((git ? !head && [...r.parentNode.children].indexOf(r) % 2 : head) && { fillColor: SOFT }), ...(cs > 1 && { colSpan: cs }), ...(rs > 1 && { rowSpan: rs }),
          };
          x += cs;
        }
      });
      const wide = len.reduce((a, b) => a + b * 5.6 * Z + 13, 0) > width;
      const longest = Math.max(...len);
      const flexible = len.map((n) => wide && (n > 14 || n === longest || cols > 6));
      // Krótkie kolumny obok długich nie łamią się, np. „1000 zł”.
      if (wide) grid.forEach((r) => r.forEach((c, x) => { if (c?.stack && !c.colSpan && !flexible[x]) c.noWrap = true; }));
      let head = 0;
      while (head < rows.length - 1 && [...rows[head].cells].every((c) => c.tagName === 'TH')) head++;
      return [{
        margin: [0, 2, 0, 10],
        table: {
          headerRows: head, dontBreakRows: rows.every((r) => r.textContent.length < 1200),
          widths: flexible.map((f) => (f ? '*' : 'auto')),
          body: grid.map((r) => r.map((c) => c || { text: '' })),
        },
        layout: { hLineWidth: () => 0.6, vLineWidth: () => 0.6, hLineColor: () => LINE, vLineColor: () => LINE, paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 4, paddingBottom: () => 4 },
      }];
    }

    function block(el, st, width, props) {
      const tag = el.tagName;
      if (H_SIZE[tag]) {
        const size = (git ? GH_SIZE : H_SIZE)[tag] * Z, rule = tag === 'H2' || (git && tag === 'H1');
        const parts = paragraphs([...el.childNodes], { ...st, bold: use.bold !== false, fontSize: size, font: HEAD, ...(git && tag === 'H6' ? { color: GREY } : use.cHead && { color: use.cHead }), lineHeight: 1.465 / HEIGHT[HEAD] }, width, {});
        const first = parts.find((p) => p.text);
        if (first) Object.assign(first, { headlineLevel: +tag[1], margin: [0, size * 0.75, 0, size * (rule ? 0.12 : 0.35)], ...(el.id && { id: el.id }) });
        if (first && rule) parts.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: width, y2: 0, lineWidth: 0.6, lineColor: use.cLine || LINE }], margin: [0, 0, 0, size * 0.45] });
        return parts;
      }
      switch (tag) {
        case 'P': return paragraphs([...el.childNodes], st, width, props);
        case 'SUMMARY': case 'DT': return paragraphs([...el.childNodes], { ...st, bold: true }, width, props);
        case 'HR': return [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: width, y2: 0, lineWidth: git ? 2.6 : 0.6, lineColor: LINE }], margin: [0, 8, 0, 12] }];
        case 'UL': case 'OL': {
          const items = [...el.children].filter((c) => c.tagName === 'LI').map((li) => {
            const kids = children(li, st, width - 20, { margin: [0, 0, 0, 3] });
            const task = li.querySelector(':scope > input, :scope > p > input');
            return { stack: kids.length ? kids : [{ text: ' ' }], ...(task && { listType: 'none' }) };
          });
          if (!items.length) return [];
          const list = tag === 'UL' ? { ul: items, ...(use.cLine && !git && { markerColor: use.cLine }) } : { ol: items, start: el.start };
          return [{ ...list, margin: [0, 0, 0, el.closest('li') ? 0 : 6] }];
        }
        case 'BLOCKQUOTE': return [{
          margin: [0, 0, 0, 8],
          table: { widths: ['*'], body: [[{ stack: [...(el.dataset.alert ? [{ text: runs(t(ALERTS[el.dataset.alert][0]), { ...st, bold: true, color: alertColor(el) }), margin: [0, 0, 0, 4] }] : []), ...children(el, el.dataset.alert ? st : { ...st, color: GREY }, width - 16)] }]] },
          layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 2.5 : 0), vLineColor: () => (el.dataset.alert ? alertColor(el) : use.cLine || LINE), paddingLeft: () => 10, paddingTop: () => 2, paddingBottom: () => 0 },
        }];
        case 'PRE': {
          const st = { font: CODE, fontSize: (git ? 8.9 : 8.5) * Z, lineHeight: 1.397 / HEIGHT[CODE], preserveLeadingSpaces: true }, parts = [];
          const walk = (n, color) => {
            if (n.nodeType === 3) { parts.push([n.data.replace(/\t/g, '    '), color]); return; }
            const hit = SYNTAX.find(([re]) => re.test(n.className || ''));
            n.childNodes.forEach((c) => walk(c, hit ? hit[use.dark ? 3 : git ? 2 : 1] : color));
          };
          walk(el);
          if (parts.length) parts[parts.length - 1][0] = parts[parts.length - 1][0].replace(/\n$/, '');
          const text = parts.flatMap(([t, color]) => (t ? runs(t, { ...st, ...(color && { color }) }) : []));
          return [{
            margin: [0, 2, 0, 10],
            table: { widths: ['*'], body: [[{ text: text.length ? text : runs(' ', st), preserveLeadingSpaces: true, fillColor: SOFT }]] },
            layout: { hLineWidth: () => (git ? 0 : 0.6), vLineWidth: () => (git ? 0 : 0.6), hLineColor: () => LINE, vLineColor: () => LINE, paddingLeft: () => (git ? 11 : 9), paddingRight: () => (git ? 11 : 9), paddingTop: () => (git ? 10 : 7), paddingBottom: () => (git ? 10 : 7) },
          }];
        }
        case 'TABLE': return table(el, st, width);
        default:
          if (el.classList.contains('page-break')) return [{ text: '', pageBreak: 'after' }];
          return children(el, st, width, props);
      }
    }
    return children(root, { font: TEXT, lineHeight: LINE_H / HEIGHT[TEXT] }, CONTENT_W);
  }

  // Zwraca { blob, missing: liczba pominiętych obrazów, emoji: czy są emoji }.
  window.markdownPdf = async (root, title, scale = 1, fonts = {}) => {
    await load();
    Z = scale; use = fonts;
    for (const f of [use.head, use.text, use.code]) {
      if (!f || READY.get(f.name) === f.files) continue;
      const vfs = {}, face = {};
      for (const [k, buf] of Object.entries(f.files)) vfs[`${f.name}-${k}.ttf`] = { data: new Uint8Array(buf), encoding: 'binary' };
      const pick = (...ks) => `${f.name}-${ks.find((k) => f.files[k])}.ttf`;
      face[f.name] = { normal: pick('normal'), bold: pick('bold', 'normal'), italics: pick('italic', 'normal'), bolditalics: pick('bolditalic', 'bold', 'italic', 'normal') };
      window.pdfMake.addVirtualFileSystem(vfs); window.pdfMake.addFonts(face);
      HEIGHT[f.name] = f.info.height; READY.set(f.name, f.files);
    }
    const images = new Map();
    await Promise.all([...root.querySelectorAll('img')].filter((el) => !hiddenTone(el)).map(async (el) => images.set(el, await readImage(el))));
    const content = build(root, images);
    while (content.length && content[content.length - 1].pageBreak) content.pop();
    const tone = paper();
    const blob = await window.pdfMake.createPdf({
      ...(tone.bg && { background: (_, size) => ({ canvas: [{ type: 'rect', x: 0, y: 0, w: size.width, h: size.height, color: tone.bg }] }) }),
      info: { title }, pageSize: 'A4', pageMargins: [MARGIN, 50, MARGIN, 54],
      defaultStyle: { font: use.text?.name || 'Roboto', fontSize: 10.5 * Z, lineHeight: 1.25, color: use.cText || tone.text },
      content: content.length ? content : [{ text: ' ' }],
      footer: (page, pages) => ({ text: `${page} / ${pages}`, alignment: 'center', fontSize: 8.5, color: tone.grey, margin: [0, 20, 0, 0] }),
      // Nagłówek nie zostaje sam na dole strony.
      pageBreakBefore: (n, q) => !!n.headlineLevel && q.getFollowingNodesOnPage().every((x) => x.canvas) && q.getPreviousNodesOnPage().length > 0,
    }).getBlob();
    return { blob, missing: [...images.values()].filter((v) => !v).length, emoji: EMOJI.test(root.textContent) };
  };
})();
