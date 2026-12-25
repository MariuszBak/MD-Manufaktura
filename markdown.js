// Zamienia edytowany HTML dokumentu z powrotem na markdown.
(() => {
  'use strict';
  const W = '\\p{L}\\p{N}';
  const LONE_UNDERSCORE = new RegExp(`(?<![${W}])_|_(?![${W}])`, 'gu');
  const WORD = new RegExp(`[${W}]`, 'u');

  const esc = (t) => {
    let s = t
      .replace(/\\(?=[!-/:-@[-`{-~])/g, '\\\\')
      .replace(/`/g, '\\`')
      .replace(/\*/g, (m, i) => (/\s/.test(t[i - 1] || '') && /\s/.test(t[i + 1] || '') ? m : '\\*'))
      .replace(LONE_UNDERSCORE, '\\_')
      .replace(/\[(?=[^\]]*\][([:])/g, '\\[')
      .replace(/<(?=[a-z/!?])/gi, '\\<')
      .replace(/&(?=#?\w+;)/g, '\\&');
    if ((s.match(/~/g) || []).length > 1) s = s.replace(/~/g, '\\~');
    return s;
  };
  // Znaki, które na początku linii zrobiłyby z akapitu nagłówek, listę lub cytat.
  const escStart = (s) => s.replace(/^[ \t]+/gm, '')
    .replace(/^(#{1,6})(?=\s|$)/gm, '\\$1')
    .replace(/^(=+|-+)[ \t]*$/gm, '\\$1')
    .replace(/^([-+*])(?=\s)/gm, '\\$1')
    .replace(/^(\d{1,9})([.)])(?=\s|$)/gm, '$1\\$2')
    .replace(/^>/gm, '\\>');

  const codeSpan = (t) => {
    const s = t.replace(/\n/g, ' ');
    if (!s) return '';
    const n = Math.max(0, ...(s.match(/`+/g) || []).map((x) => x.length)), f = '`'.repeat(n + 1);
    const pad = /^`|`$/.test(s) || (/^ .* $/.test(s) && s.trim()) ? ' ' : '';
    return f + pad + s + pad + f;
  };
  const dest = (u) => (/[\s()<>]/.test(u) ? `<${u.replace(/[<>\n]/g, encodeURIComponent)}>` : u);
  // Ścieżka pliku bez kodowania polskich znaków i spacji.
  const pretty = (s) => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    try { const d = decodeURI(s.replace(/%25/g, '%2525')); return encodeURI(d).replace(/%25/g, '%') === s ? d : s; } catch { return s; }
  };
  const title = (t) => (t ? ` "${t.replace(/"/g, '\\"')}"` : '');
  const cleanTag = (el) => {
    const c = el.cloneNode(false);
    c.removeAttribute('style');
    if (c.id.startsWith?.('md-')) c.id = c.id.slice(3);
    if (c.hasAttribute('class')) c.setAttribute('class', c.getAttribute('class').replace(/(^|\s)md-/g, '$1'));
    if (c.dataset.mdSrc) { c.setAttribute('src', c.dataset.mdSrc); c.removeAttribute('data-md-src'); }
    return c.outerHTML;
  };

  // Czy blok miał w źródle &nbsp;. Wtedy twarde spacje wracają w tym samym zapisie, a nie giną przy przycinaniu.
  let entity = false;
  const plain = (t) => (entity ? esc(t).replace(/\u00a0/g, '&nbsp;') : esc(t));

  // ---------- Tekst w wierszu ----------
  function runs(nodes, br) {
    const out = [];
    const add = (r) => {
      const p = out[out.length - 1];
      if (p && p.raw == null && r.raw == null && p.a === r.a && p.b === r.b && p.i === r.i && p.s === r.s && p.c === r.c) p.t += r.t;
      else out.push({ ...r });
    };
    const walk = (n, m) => {
      if (n.nodeType === 3) { if (n.data) add({ ...m, t: n.data }); return; }
      if (n.nodeType !== 1) return;
      const kids = (mm) => n.childNodes.forEach((c) => walk(c, mm));
      switch (n.tagName) {
        case 'STRONG': case 'B': return kids({ ...m, b: true });
        case 'EM': case 'I': return kids({ ...m, i: true });
        case 'DEL': case 'S': case 'STRIKE': return kids({ ...m, s: true });
        case 'CODE': if (n.textContent) add({ ...m, c: true, t: n.textContent }); return;
        case 'A': return n.getAttribute('href') ? kids({ ...m, a: n }) : kids(m);
        case 'BR': add({ raw: br, br: true }); return;
        case 'INPUT': return;
        case 'IMG': {
          if (n.hasAttribute('width') || n.hasAttribute('height') || n.hasAttribute('align')) { add({ ...m, raw: cleanTag(n) }); return; }
          add({ ...m, raw: `![${(n.getAttribute('alt') || '').replace(/[[\]\\]/g, '\\$&')}](${dest(pretty(n.dataset.mdSrc || n.getAttribute('src') || ''))}${title(n.getAttribute('title'))})` });
          return;
        }
        case 'FONT': case 'P': case 'DIV': return kids(m);
        case 'SPAN': if (![...n.attributes].some((a) => !['style', 'class'].includes(a.name))) return kids(m);
        // falls through
        default: {
          const tag = cleanTag(n), end = `</${n.tagName.toLowerCase()}>`;
          add({ ...m, raw: tag.slice(0, -end.length) }); kids(m); add({ ...m, raw: end });
        }
      }
    };
    nodes.forEach((n) => walk(n, {}));
    // Przeglądarka zostawia pusty <br> na końcu bloku.
    if (out.length && out[out.length - 1].br) out.pop();
    return out;
  }
  const MARKS = [['a'], ['b', '**', 'strong'], ['i', '*', 'em'], ['s', '~~', 'del']];
  function emit(rs, k, prev, next) {
    if (k === MARKS.length) return rs.map((r) => r.raw ?? (r.c ? codeSpan(r.t) : plain(r.t))).join('');
    const [key, sign, tag] = MARKS[k];
    let out = '';
    for (let i = 0; i < rs.length;) {
      let j = i + 1;
      while (j < rs.length && rs[j][key] === rs[i][key]) j++;
      const on = rs[i][key], after = j < rs.length ? (rs[j].raw ?? rs[j].t)[0] : next, before = out.slice(-1) || prev;
      const inner = emit(rs.slice(i, j), k + 1, before, after);
      const [, l, mid, r] = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (!on || !mid) out += inner;
      else if (key === 'a') {
        const href = on.getAttribute('href'), text = rs.slice(i, j).map((x) => x.t ?? '').join('').trim();
        if (out.endsWith('!')) out = out.slice(0, -1) + '\\!';
        const bare = !on.title && ((/^https?:\/\//.test(text) && href === text) || href === 'mailto:' + text) && !/[\s*]/.test(text);
        out += l + (bare ? text : `[${mid}](${dest(pretty(href))}${title(on.getAttribute('title'))})`) + r;
      } else {
        // Znacznik przy interpunkcji i literze nie zadziała w markdown, wtedy zostaje HTML.
        const first = mid[0], last = mid.slice(-1);
        const bad = (!l && WORD.test(before || '') && !WORD.test(first)) || (!r && WORD.test(after || '') && !WORD.test(last));
        out += l + (bad ? `<${tag}>${mid}</${tag}>` : sign + mid + sign) + r;
      }
      i = j;
    }
    return out;
  }
  const inline = (nodes, br = '\\\n') => emit(runs(nodes, br), 0, '', '').replace(/[ \t]+$/gm, '').trim();

  // ---------- Bloki ----------
  const BLOCK = /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|PRE|HR|TABLE|DETAILS|SECTION|ARTICLE|DL|FIGURE)$/;
  const isBlock = (n) => n.nodeType === 1 && BLOCK.test(n.tagName);
  const codeText = (el) => {
    let s = '';
    const walk = (n) => { if (n.nodeType === 3) s += n.data; else if (n.tagName === 'BR') s += '\n'; else n.childNodes.forEach(walk); };
    walk(el);
    return s.replace(/\n$/, '');
  };
  const indent = (s, by) => s.replace(/\n(?=[^\n])/g, '\n' + by);

  function list(el, opt) {
    const ol = el.tagName === 'OL';
    const items = [];
    for (const c of el.children) {
      if (c.tagName === 'LI') items.push([c]);
      else if (items.length) items[items.length - 1].push(c); // lista wprost w liście
    }
    const loose = items.some(([li]) => [...li.children].some((c) => c.tagName === 'P'));
    let n = ol ? el.start : 0;
    return items.map(([li, ...more]) => {
      const box = li.querySelector(':scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]');
      const mark = ol ? `${n++}${opt.alt ? ')' : '.'} ` : `${opt.bullet || (opt.alt ? '*' : '-')} `;
      const body = blocks([...li.childNodes, ...more], {}).join(loose ? '\n\n' : '\n');
      return (mark + (box ? (box.checked ? '[x] ' : '[ ] ') : '') + indent(body, ' '.repeat(mark.length))).trimEnd();
    }).join(loose ? '\n\n' : '\n');
  }
  function table(el) {
    const rows = [...el.rows].map((r) => [...r.cells]);
    if (!rows.length) return '';
    const n = Math.max(...rows.map((r) => r.length));
    const text = rows.map((r) => Array.from({ length: n }, (_, i) => (r[i] ? inline([...r[i].childNodes], '<br>').replace(/\n+/g, ' ').replace(/\|/g, '\\|') : '')));
    const w = Array.from({ length: n }, (_, i) => Math.min(40, Math.max(3, ...text.map((r) => r[i].length))));
    const line = (r) => '| ' + r.map((c, i) => c.padEnd(w[i])).join(' | ') + ' |';
    const rule = w.map((len, i) => {
      const a = rows[0][i]?.getAttribute('align');
      return (a === 'left' || a === 'center' ? ':' : '-') + '-'.repeat(len - 2) + (a === 'right' || a === 'center' ? ':' : '-');
    });
    return [line(text[0]), line(rule), ...text.slice(1).map(line)].join('\n');
  }
  function blocks(nodes, opt) {
    const out = [];
    let line = [], prev = '';
    const flush = () => { const s = escStart(inline(line)); if (s) { out.push(s); prev = 'P'; } line = []; };
    for (const n of nodes) {
      if (!isBlock(n)) { line.push(n); continue; }
      flush();
      const tag = n.tagName;
      let s = '';
      if (n.classList.contains('page-break')) s = '<!-- pagebreak -->';
      else if (/^H[1-6]$/.test(tag)) {
        const t = inline([...n.childNodes], ' ').replace(/\s*\n\s*/g, ' ').replace(/(\s)(#+)$/, '$1\\$2');
        s = t && '#'.repeat(+tag[1]) + ' ' + t;
      } else if (tag === 'P' || tag === 'DIV') {
        const inner = blocks([...n.childNodes], opt);
        if (inner.length) { out.push(...inner); prev = tag; }
        continue;
      } else if (tag === 'UL' || tag === 'OL') s = list(n, { bullet: opt.bullet, alt: prev === tag });
      else if (tag === 'BLOCKQUOTE') s = ((n.dataset.alert ? `[!${n.dataset.alert}]\n` : '') + blocks([...n.childNodes], {}).join('\n\n')).trim().replace(/^/gm, '> ').replace(/^> $/gm, '>');
      else if (tag === 'HR') s = '---';
      else if (tag === 'PRE') {
        const code = codeText(n), lang = (n.querySelector('code')?.className.match(/language-(\S+)/) || [])[1] || '';
        const longest = Math.max(2, ...(code.match(/^\s*`{3,}/gm) || []).map((x) => x.trim().length)), f = '`'.repeat(longest + 1);
        s = `${f}${opt.info ?? lang}\n${code}${code ? '\n' : ''}${f}`;
      } else if (tag === 'FIGURE' && n.dataset.mermaid !== undefined) s = `\`\`\`mermaid\n${n.dataset.mermaid}\n\`\`\``;
      else if (tag === 'TABLE') s = table(n);
      else s = n.outerHTML;
      if (s) { out.push(s); prev = tag; }
    }
    flush();
    return out;
  }

  // `orig` to dotychczasowe źródło bloku: zachowujemy z niego znak listy, opis bloku kodu i twarde spacje.
  window.toMarkdown = (root, orig = '') => {
    const opt = { bullet: (orig.match(/^ {0,3}([-*+])\s/) || [])[1], info: root.querySelectorAll('pre').length === 1 ? (orig.match(/^ {0,3}(?:`{3,}|~{3,})[ \t]*([^\n`]*)/) || [])[1] : undefined };
    entity = orig.includes('&nbsp;');
    const s = blocks([...root.childNodes], opt).join('\n\n');
    return /\u00a0|&nbsp;/.test(orig) ? s : s.replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '');
  };
  Object.assign(window.toMarkdown, { dest, pretty });
})();
