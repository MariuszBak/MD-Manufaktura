// Diagram Mermaid jako lista elementów do edycji i z powrotem jako kod.
// read() zwraca null, gdy kod ma coś, czego edytor nie umie zachować. Taki diagram zmienia się w kodzie.
'use strict';
window.diagramModel = (() => {
  const ID = /^[\p{L}\p{N}_]+(?:-(?![-.>])[\p{L}\p{N}_]+)*/u;
  const NAMED = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: '\u00a0' };
  const decode = (s) => s.replace(/#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10FFFF))).replace(/#(\w+);/g, (m, n) => NAMED[n] ?? m).replace(/<br\s*\/?>/gi, '\n');
  // Jedno przejście, żeby średnik z „#35;” nie był zamieniany drugi raz.
  const encode = (s, more = '') => s.replace(/[#"<;]/g, (c) => (c === ';' ? (more ? '#59;' : c) : { '#': '#35;', '"': '#quot;', '<': '#lt;' }[c])).replace(/\s*\n\s*/g, '<br>');
  const HTML = /<(?!br\s*\/?>)\/?[a-z]/i;
  const quote = (s) => (/^[\p{L}\p{N}][\p{L}\p{N} ,.?!%-]*$/u.test(s) && !/ $|^end$/i.test(s) ? s : `"${encode(s) || ' '}"`);

  // Wiersze przed nagłówkiem (ustawienia, komentarze) zostają bez zmian.
  function split(code) {
    const lines = code.replace(/\r\n?/g, '\n').split('\n');
    let i = 0;
    if (lines[0]?.trim() === '---') { i = lines.findIndex((l, n) => n && l.trim() === '---') + 1; if (!i) return null; }
    while (i < lines.length && (!lines[i].trim() || /^\s*%%/.test(lines[i]))) { if (/^\s*%%\{(?!.*\}%%)/.test(lines[i])) return null; i++; }
    return i < lines.length && { before: lines.slice(0, i), head: lines[i].trim(), rest: lines.slice(i + 1).map((l) => l.trim()).filter(Boolean) };
  }
  const join = (m, head, lines) => [...m.before, head, ...lines.map((l) => '  ' + l)].join('\n');

  // ---------- Schemat blokowy ----------
  const SHAPES = [['(((', ')))'], ['((', '))'], ['([', '])'], ['(', ')'], ['[[', ']]'], ['[(', ')]'], ['[/', '/]'], ['[\\', '\\]'], ['[/', '\\]'], ['[\\', '/]'], ['[', ']'], ['{{', '}}'], ['{', '}'], ['>', ']']];
  const ARROW = /^(<-{2,}>|-{2,}>|-{3,}|<={2,}>|={2,}>|={3,}|<-\.+->|-\.+->|-\.+-)/;
  const KEEP = /^(%%|(classDef|class|style|linkStyle|click|accTitle|accDescr)\b)/;
  function readFlow({ before, head, rest }) {
    const h = head.match(/^(flowchart|graph)(?:\s+(TB|TD|BT|LR|RL))?\s*;?$/);
    if (!h) return null;
    const m = { kind: 'flow', before, word: h[1], dir: h[2] === 'TB' || !h[2] ? 'TD' : h[2], nodes: [], edges: [], extra: [] };
    if (rest.some((l) => !KEEP.test(l) && HTML.test(l))) return null;
    for (const line of rest) {
      if (KEEP.test(line)) { if (/\{\s*$/.test(line)) return null; m.extra.push(line); continue; }
      if (/^(subgraph|direction)\b|^end$/.test(line)) return null;
      let s = line;
      const skip = () => { s = s.trimStart(); };
      const node = () => {
        const id = s.match(ID)?.[0];
        if (!id) return null;
        s = s.slice(id.length);
        let n = m.nodes.find((x) => x.id === id);
        if (!n) m.nodes.push(n = { id, text: id, open: '[', close: ']' });
        for (const [open, close] of SHAPES) {
          if (!s.startsWith(open)) continue;
          const body = s.slice(open.length), q = body.match(/^\s*"([^"]*)"\s*/);
          let end;
          if (q) { if (!body.slice(q[0].length).startsWith(close)) continue; if (q[1].startsWith('`')) return null; end = q[0].length; n.text = decode(q[1]); } else {
            end = body.indexOf(close);
            if (end < 0 || /[[\](){}"|]/.test(body.slice(0, end))) continue;
            n.text = decode(body.slice(0, end).trim());
          }
          Object.assign(n, { open, close });
          s = body.slice(end + close.length);
          break;
        }
        const c = s.match(/^:::([\w-]+)/);
        if (c) { n.cls = c[1]; s = s.slice(c[0].length); }
        return n;
      };
      const group = () => {
        const out = [];
        do { skip(); const n = node(); if (!n) return null; out.push(n); } while (/^\s+&\s/.test(s) && (s = s.replace(/^\s+&/, '')));
        return out;
      };
      let from = group();
      if (!from) return null;
      for (skip(); s && s !== ';'; skip()) {
        let op = s.match(ARROW)?.[0], text = '';
        if (op) {
          // „A---oB” to dla Mermaid strzałka z kółkiem, a nie krok „oB”.
          if (!op.endsWith('>') && /^[ox]/.test(s.slice(op.length))) return null;
          s = s.slice(op.length).trimStart();
          const l = s.match(/^\|\s*(?:"([^"]*)"|([^|"]*))\s*\|/);
          if (l) { text = decode((l[1] ?? l[2]).trim()); s = s.slice(l[0].length); }
        } else {
          const l = s.match(/^(--|==|-\.)\s+(?:"([^"]*)"|([^"|]+?))\s+(-{2,}>|-{3,}|={2,}>|={3,}|\.+->|\.+-)/);
          if (!l) return null;
          op = (l[1] === '-.' ? '-' : '') + l[4]; text = decode((l[2] ?? l[3]).trim()); s = s.slice(l[0].length);
          if (!ARROW.test(op)) return null;
        }
        const to = group();
        if (!to) return null;
        for (const a of from) for (const b of to) m.edges.push({ from: a.id, to: b.id, op, text });
        from = to;
      }
    }
    return m;
  }
  const writeFlow = (m) => join(m, `${m.word} ${m.dir}`, [
    ...m.nodes.map((n) => n.id + (n.text === n.id && n.open === '[' && n.close === ']' ? '' : n.open + quote(n.text) + n.close) + (n.cls ? ':::' + n.cls : '')),
    ...m.edges.map((e) => `${e.from} ${e.op}${e.text.trim() ? `|${quote(e.text.trim())}|` : ''} ${e.to}`),
    ...m.extra,
  ]);
  function freeId(m) {
    const used = new Set(m.nodes.map((n) => n.id));
    for (let i = 0; ; i++) { const id = i < 26 ? String.fromCharCode(65 + i) : 'N' + (i - 25); if (!used.has(id)) return id; }
  }

  // ---------- Sekwencja: kto do kogo i co ----------
  const MSG = /^([^:]+?)\s*(<<-->>|<<->>|-->>|->>|-->|->|--x|-x|--\)|-\))\s*([+-]?)\s*([^:]+?)\s*:\s*(.*)$/;
  function readSequence({ before, head, rest }) {
    if (!/^sequenceDiagram\s*;?$/.test(head)) return null;
    if (rest.some((l) => HTML.test(l))) return null;
    const m = { kind: 'sequence', before, people: [], items: [] };
    const person = (id) => { if (!m.people.some((p) => p.id === id)) m.people.push({ id, name: id }); return id; };
    for (const line of rest) {
      const p = line.match(/^(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/);
      if (p) {
        if (p[2].includes('@{')) return null;
        person(p[2]); Object.assign(m.people.find((x) => x.id === p[2]), { word: p[1], name: decode(p[3] || p[2]) });
        m.items.push({ person: p[2] }); continue;
      }
      const g = /^(%%|note\b|loop\b|alt\b|else\b|opt\b|par\b|and\b|rect\b|box\b|end\b|activate\b|deactivate\b|autonumber\b|critical\b|option\b|break\b|create\b|destroy\b|title\b|acc|links?\b)/i.test(line) ? null : line.match(MSG);
      if (g) m.items.push({ from: person(g[1]), op: g[2], sign: g[3], to: person(g[4]), text: decode(g[5].replace(/;$/, '')) });
      else m.items.push({ raw: line });
    }
    return m;
  }
  function writeSequence(m) {
    const plain = (p) => p.id === p.name && /^[\p{L}\p{N}_ ]+$/u.test(p.id) && !/^end$/i.test(p.id);
    const line = (p) => `${p.word || 'participant'} ${p.id}${plain(p) ? '' : ' as ' + encode(p.name || p.id, ';')}`;
    const loose = m.people.filter((p) => !m.items.some((x) => x.person === p.id)), used = (p) => m.items.some((x) => x.from === p.id || x.to === p.id);
    // Osoby bez własnego wiersza zapisujemy na początku dopiero, gdy któraś tego wymaga.
    const say = loose.some((p) => !plain(p) || !used(p)) || m.ordered ? loose.map(line) : [];
    return join(m, 'sequenceDiagram', [...say, ...m.items.map((x) => x.raw ?? (x.person ? line(m.people.find((p) => p.id === x.person)) : `${x.from}${x.op}${x.sign || ''}${x.to}: ${encode(x.text, ';')}`))]);
  }
  function addPerson(m, name) {
    let id = 'P1';
    for (let i = 2; m.people.some((p) => p.id === id); i++) id = 'P' + i;
    m.people.push({ id, name });
    return id;
  }

  // ---------- Wykres kołowy ----------
  function readPie({ before, head, rest }) {
    const h = head.match(/^pie(\s+showData)?(?:\s+title\s+(.*))?$/);
    if (!h) return null;
    const m = { kind: 'pie', before, title: decode(h[2] || ''), values: !!h[1], parts: [], extra: [] };
    for (const line of rest) {
      const p = line.match(/^"((?:[^"\\]|\\.)*)"\s*:\s*(\d+(?:\.\d+)?)$/), title = line.match(/^title\s+(.*)$/);
      if (p) m.parts.push({ name: decode(p[1].replace(/\\(.)/g, '$1')), value: p[2] }); else if (title) m.title = decode(title[1]); else if (line === 'showData') m.values = true; else if (/^(%%|accTitle|accDescr\s*:)/.test(line)) m.extra.push(line); else return null;
    }
    return m;
  }
  const number = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? String(n) : '0'; };
  const writePie = (m) => join(m, `pie${m.values ? ' showData' : ''}${m.title.trim() ? ' title ' + encode(m.title.trim(), ';') : ''}`, [...m.parts.map((p) => `"${encode(p.name) || ' '}" : ${number(p.value)}`), ...m.extra]);

  const read = (code) => { const s = split(code); return s ? readFlow(s) || readSequence(s) || readPie(s) : null; };
  const write = (m) => ({ flow: writeFlow, sequence: writeSequence, pie: writePie })[m.kind](m);
  const fresh = {
    flow: () => ({ kind: 'flow', before: [], word: 'flowchart', dir: 'LR', extra: [], nodes: [{ id: 'A', text: t('Początek'), open: '([', close: '])' }, { id: 'B', text: t('Decyzja'), open: '{', close: '}' }, { id: 'C', text: t('Koniec'), open: '([', close: '])' }], edges: [{ from: 'A', to: 'B', op: '-->', text: '' }, { from: 'B', to: 'C', op: '-->', text: t('tak') }] }),
    sequence: () => ({ kind: 'sequence', before: [], people: [{ id: 'P1', name: t('Klient') }, { id: 'P2', name: t('Sklep') }], items: [{ from: 'P1', op: '->>', to: 'P2', text: t('Pytanie') }, { from: 'P2', op: '-->>', to: 'P1', text: t('Odpowiedź') }] }),
    pie: () => ({ kind: 'pie', before: [], title: t('Udział'), values: false, extra: [], parts: [{ name: t('Pierwszy'), value: '60' }, { name: t('Drugi'), value: '40' }] }),
  };
  return { read, write, fresh, freeId, addPerson };
})();
