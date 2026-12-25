// Krótkie komunikaty i pytania.
'use strict';
(() => {
  const $ = (id) => document.getElementById(id), box = $('toast'), dlg = $('msg');
  let timer = 0;
  window.toast = (msg, ms = 6000) => {
    box.textContent = msg; box.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { box.hidden = true; }, ms);
  };
  window.failed = (what) => (e) => { if (e?.name !== 'AbortError') { console.error(e); toast(`${what} ${e?.message || ''}`, 9000); } };
  // Pytanie z przyciskami [id, napis]. Pierwszy jest główny. Zwraca { id, value } albo null po anulowaniu.
  // Krótki formularz. Pole: { id, label, value, options, area, need }. Zwraca { id: wartość } albo null po anulowaniu.
  window.form = ({ title, fields, ok, note = '' }) => {
    const box = $('formDlg'), f = box.firstElementChild, name = $('formTitle'), hint = document.createElement('p'), row = document.createElement('div');
    name.textContent = title; hint.textContent = note; hint.hidden = !note; row.className = 'row';
    const inputs = fields.map((x) => {
      const n = document.createElement(x.options ? 'select' : x.area ? 'textarea' : 'input');
      if (x.options) n.append(...x.options.map(([value, text]) => new Option(text, value)));
      n.name = x.id; n.value = x.value; n.required = !!x.need; n.autocomplete = 'off';
      return n;
    });
    const no = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: t('Anuluj'), onclick: () => box.close('') });
    row.append(no, Object.assign(document.createElement('button'), { className: 'btn primary', textContent: ok, value: 'ok' }));
    f.replaceChildren(name, ...inputs.map((n, i) => { const l = document.createElement('label'); l.append(fields[i].label, n); return l; }), hint, row);
    box.returnValue = ''; box.showModal(); inputs[0].focus();
    return new Promise((done) => box.addEventListener('close', () => done(box.returnValue ? Object.fromEntries(inputs.map((n) => [n.name, n.value.trim()])) : null), { once: true }));
  };
  let queue = Promise.resolve();
  window.choose = (opts) => (queue = queue.then(() => show(opts)));
  function show({ title, text = '', input, image, buttons, cancel = t('Anuluj') }) {
    const field = $('msgInput'), pic = $('msgImage'), row = $('msgRow');
    $('msgTitle').textContent = title; $('msgText').textContent = text; $('msgText').hidden = !text;
    field.hidden = input === undefined; field.value = input || ''; field.setAttribute('aria-label', title);
    pic.hidden = !image; if (image) pic.src = image; else pic.removeAttribute('src');
    const make = (id, label, main) => Object.assign(document.createElement('button'), { type: main ? 'submit' : 'button', className: main ? 'btn primary' : 'btn', textContent: label, value: id, onclick: main ? null : () => dlg.close(id) });
    row.replaceChildren(make('', cancel), ...buttons.slice(1).map(([id, label]) => make(id, label)), make(buttons[0][0], buttons[0][1], true));
    dlg.returnValue = ''; dlg.showModal();
    if (field.hidden) row.lastElementChild.focus(); else { field.focus(); field.setSelectionRange(0, field.value.replace(/\.[^.]+$/, '').length); }
    return new Promise((ok) => dlg.addEventListener('close', () => ok(dlg.returnValue ? { id: dlg.returnValue, value: field.value.trim() } : null), { once: true }));
  }
})();
