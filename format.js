// Formatowanie w kodzie markdown: pogrubienie, listy, tabele, linki.
'use strict';
window.createFormat = ({ cm, ask }) => {
  function wrap(mark) {
    const L = mark.length;
    if (!cm.somethingSelected()) {
      const w = cm.findWordAt(cm.getCursor());
      if (/[\p{L}\p{N}]/u.test(cm.getRange(w.anchor, w.head))) cm.setSelection(w.anchor, w.head);
      else { cm.replaceSelection(mark + mark); const c = cm.getCursor(); cm.setCursor({ line: c.line, ch: c.ch - L }); return; }
    }
    const from = cm.getCursor('from'), to = cm.getCursor('to'), sel = cm.getSelection();
    // Gwiazdki liczymy, bo * i ** mogą otaczać ten sam tekst.
    const has = (a, b) => {
      if (mark[0] !== '*') return a.endsWith(mark) && b.startsWith(mark);
      const n = Math.min(a.match(/\**$/)[0].length, b.match(/^\**/)[0].length);
      return L === 1 ? n % 2 === 1 : n >= 2;
    };
    if (has(cm.getLine(from.line).slice(0, from.ch), cm.getLine(to.line).slice(to.ch))) {
      cm.replaceRange('', to, { line: to.line, ch: to.ch + L });
      cm.replaceRange('', { line: from.line, ch: from.ch - L }, from);
      return;
    }
    const [, a, mid, b] = sel.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const inside = mark[0] === '*' ? has(mid.match(/^\**/)[0], mid.match(/\**$/)[0]) : has(mid.slice(0, L), mid.slice(-L));
    if (inside && mid.length > 2 * L) { cm.replaceSelection(a + mid.slice(L, -L) + b, 'around'); return; }
    const s = cm.indexFromPos(from) + a.length + L;
    cm.replaceSelection(a + mark + mid + mark + b);
    cm.setSelection(cm.posFromIndex(s), cm.posFromIndex(s + mid.length));
  }
  function lines(fn) {
    const a = cm.getCursor('from').line, end = cm.getCursor('to');
    const b = end.line > a && end.ch === 0 ? end.line - 1 : end.line;
    const old = [];
    for (let i = a; i <= b; i++) old.push(cm.getLine(i));
    const next = fn(old), last = a + next.length - 1;
    cm.replaceRange(next.join('\n'), { line: a, ch: 0 }, { line: b, ch: cm.getLine(b).length });
    if (last === a) cm.setCursor({ line: a, ch: next[0].length });
    else cm.setSelection({ line: a, ch: 0 }, { line: last, ch: next[next.length - 1].length });
  }
  const heading = (n) => lines((ls) => ls.map((l) => {
    const m = l.match(/^(#{1,6})\s+(.*)$/), text = m ? m[2] : l.trim();
    if (!text && ls.length > 1) return l;
    return m && m[1].length === n ? text : '#'.repeat(n) + ' ' + text;
  }));
  const LIST = /^\s*(?:[-*+]\s+\[[ xX]\]\s|[-*+]\s|\d+[.)]\s)/;
  function list(test, make) {
    lines((ls) => {
      const full = ls.filter((l) => l.trim()), off = full.length > 0 && full.every((l) => test.test(l));
      let n = 0;
      return ls.map((l) => {
        if (!l.trim() && ls.length > 1) return l;
        const ind = l.match(/^\s*/)[0], text = l.replace(LIST, '').trimStart();
        return ind + (off ? '' : make(++n)) + text;
      });
    });
  }
  // Wstawia blok oddzielony pustymi liniami i zaznacza w nim fragment `pick`.
  function insertBlock(text, pick) {
    const at = cm.getCursor('to'), l = cm.getLine(at.line), blank = !l.trim();
    const from = { line: at.line, ch: blank ? 0 : l.length };
    const prev = blank ? (at.line > 0 && cm.getLine(at.line - 1).trim() ? '\n' : '') : '\n\n';
    const after = at.line < cm.lastLine() ? (cm.getLine(at.line + 1).trim() ? '\n' : '') : '\n';
    const start = cm.indexFromPos(from) + prev.length;
    cm.replaceRange(prev + text + after, from, { line: at.line, ch: l.length });
    const i = pick ? text.indexOf(pick) : -1;
    if (i >= 0) cm.setSelection(cm.posFromIndex(start + i), cm.posFromIndex(start + i + pick.length));
    else cm.setCursor(cm.posFromIndex(start + text.length + after.length));
  }
  // Link lub obraz w kodzie: nowy albo ten, w którym stoi kursor.
  async function link(img) {
    let from = cm.getCursor('from'), to = cm.getCursor('to'), url = '', text = cm.getSelection(), title = '';
    const re = img ? /!\[((?:\\.|[^\]\\])*)\]\((<[^>]*>|[^\s)]*)(\s+"[^"]*")?\)/g : /(?<!!)\[((?:\\.|!\[[^\]]*\]\([^)]*\)|[^\]\\])*)\]\((<[^>]*>|[^\s)]*)(\s+"[^"]*")?\)/g;
    let old = null;
    if (from.line === to.line) for (const m of cm.getLine(from.line).matchAll(re)) if (m.index <= from.ch && to.ch <= m.index + m[0].length) old = m;
    if (old) {
      from = { line: from.line, ch: old.index }; to = { line: to.line, ch: old.index + old[0].length };
      text = old[1].replace(/\\([[\]\\])/g, '$1'); url = old[2].replace(/^<|>$/g, ''); title = old[3] || '';
    } else if (/^https?:\/\/\S+$/.test(text)) { url = text; text = ''; }
    const was = text, got = await ask({ img, url, text });
    cm.focus();
    if (!got) return;
    const words = got.text === was && old ? old[1] : (got.text || (img ? '' : got.url)).replace(/[[\]\\]/g, '\\$&');
    const out = got.remove ? (img ? '' : old ? old[1] : was) : `${img ? '!' : ''}[${words}](${toMarkdown.dest(got.url)}${title})`;
    cm.replaceRange(out, from, to);
    cm.setCursor(cm.posFromIndex(cm.indexFromPos(from) + out.length));
  }
  const commands = {
    h1: () => heading(1), h2: () => heading(2), h3: () => heading(3),
    bold: () => wrap('**'), italic: () => wrap('*'), strike: () => wrap('~~'), code: () => wrap('`'),
    ul: () => list(/^\s*[-*+]\s+(?!\[[ xX]\]\s)/, () => '- '),
    ol: () => list(/^\s*\d+[.)]\s/, (n) => `${n}. `),
    task: () => list(/^\s*[-*+]\s+\[[ xX]\]\s/, () => '- [ ] '),
    quote: () => lines((ls) => (ls.every((l) => l.startsWith('>')) ? ls.map((l) => l.replace(/^>\s?/, '')) : ls.map((l) => '> ' + l))),
    link: () => link(false), image: () => link(true),
    block: () => (cm.somethingSelected() ? lines((ls) => ['```', ...ls, '```']) : insertBlock('```\n' + t('kod') + '\n```', t('kod'))),
    table: () => {
      const a = t('Kolumna 1'), b = t('Kolumna 2'), row = (c) => `| ${a.replace(/./g, c)} | ${b.replace(/./g, c)} |`;
      insertBlock([`| ${a} | ${b} |`, row('-'), row(' '), row(' ')].join('\n'), a);
    },
    break: () => insertBlock('<!-- pagebreak -->'),
  };
  return { has: (name) => name in commands, run: (name) => cm.operation(commands[name]) };
};
