// Język interfejsu. Kluczem jest polski tekst, a lang/en.js podaje jego tłumaczenie.
// t('Zapisz'), t('Folder „{0}”', nazwa), count(5, 'słowo', 'słowa', 'słów') -> „5 słów”.
'use strict';
(() => {
  const get = () => { try { return localStorage.getItem('mdedit.lang'); } catch { return null; } };
  const saved = get(), listeners = [];
  let lang = ['pl', 'en'].includes(saved) ? saved : /^pl/i.test(navigator.language) ? 'pl' : 'en';
  window.t = (s, ...a) => (lang === 'en' ? EN[s] ?? s : s).replace(/\{(\d)\}/g, (_, i) => a[i]);
  window.count = (n, one, few, many) => {
    const num = n.toLocaleString(locale());
    if (lang === 'en') return `${num} ${t(one).split('|')[n === 1 ? 0 : 1] || one}`;
    return `${num} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
  };
  window.locale = () => (lang === 'en' ? 'en-GB' : 'pl-PL');
  window.onLang = (fn) => listeners.push(fn);
  // Teksty wpisane w index.html. Zapamiętujemy polski oryginał, żeby dało się wrócić.
  const fixed = [], ATTR = ['title', 'aria-label', 'placeholder'];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    if (n.nodeType === 3) { if (/\p{L}/u.test(n.data) && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) fixed.push([n, null, n.data]); } else for (const a of ATTR) if (n.hasAttribute(a)) fixed.push([n, a, n.getAttribute(a)]);
  }
  function apply() {
    document.documentElement.lang = lang;
    for (const [n, a, text] of fixed) { const v = text.replace(/\S[\s\S]*\S|\S/, (s) => t(s)); if (a) n.setAttribute(a, v); else n.data = v; }
  }
  window.lang = () => lang;
  window.setLang = (v) => {
    lang = v;
    try { localStorage.setItem('mdedit.lang', v); } catch { /* wybór działa do zamknięcia */ }
    apply(); listeners.forEach((f) => f());
  };
  if (lang === 'en') apply(); else document.documentElement.lang = lang;
})();
