// Diagramy Mermaid: blok kodu z opisem „mermaid” pokazuje się w dokumencie jako rysunek.
// Rysunek jest obrazem SVG w dwóch wersjach, dla jasnej i ciemnej kartki. Wybiera je styles.css, więc druk nie musi na nic czekać.
// Kod diagramu zostaje w data-mermaid elementu <figure> i stąd wraca do markdown.
'use strict';
window.createDiagrams = ({ paper, swap, changed, label }) => {
  const CODE = 'pre>code.language-mermaid', FONT = '"Segoe UI",system-ui,-apple-system,Roboto,sans-serif';
  const TONES = [['light', 'default'], ['dark', 'dark']], theme = (name) => mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: name, fontFamily: FONT });
  const done = new Map(); // kod -> { light, dark, w, h } albo { error }
  let lib = null;
  // Biblioteka ma 2,6 MB, dlatego wczytuje się dopiero przy pierwszym diagramie.
  const load = () => (lib ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/mermaid.js'; s.onload = ok; s.onerror = () => { lib = null; fail(new Error(t('Nie udało się wczytać {0}', s.src))); };
    document.head.append(s);
  }));

  function image(svg) {
    const box = document.createElement('template');
    box.innerHTML = svg;
    const el = box.content.querySelector('svg'), [, , w, h] = el.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
    el.setAttribute('width', w); el.setAttribute('height', h); el.style.maxWidth = '';
    return { w: Math.ceil(w), h: Math.ceil(h), url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el)) };
  }
  // Biblioteka rysuje od razu, ale każdy rodzaj diagramu i motyw musi najpierw raz wczytać. Zwraca false, gdy jeszcze go nie ma.
  function draw(code) {
    if (done.has(code)) return true;
    if (!window.mermaid) return false;
    let out;
    try {
      const got = {};
      for (const [tone, name] of TONES) { theme(name); got[tone] = image(mermaid.renderSync(code).svg); }
      out = { light: got.light.url, dark: got.dark.url, w: got.light.w, h: got.light.h };
    } catch (e) {
      if (e?.code === 'NOT_LOADED') return false;
      out = { error: String(e?.message || e).trim() };
    }
    done.set(code, out);
    while (done.size > 200) done.delete(done.keys().next().value);
    return true;
  }
  const text = (c) => c.textContent.replace(/\n$/, '');
  function show(c) {
    const pre = c.parentElement, code = text(c), d = done.get(code);
    if (!d) return;
    if (d.error) { pre.dataset.error = `${t('Błąd w diagramie')}\n${d.error}`; return; }
    const fig = document.createElement('figure');
    fig.dataset.mermaid = code; fig.contentEditable = 'false';
    if (!pre.closest('[data-source]')) fig.dataset.source = label(code);
    for (const tone of ['light', 'dark']) {
      const img = Object.assign(new Image(d.w, d.h), { src: d[tone], alt: t('Diagram') });
      img.dataset.tone = tone; fig.append(img);
    }
    pre.replaceWith(fig);
  }
  const waiting = () => [...paper.querySelectorAll(CODE)].filter((c) => !c.parentElement.dataset.error);
  // Pierwszy raz dla rodzaju diagramu. Błędy w kodzie zgłosi potem draw.
  async function prepare(code) {
    for (const [, name] of TONES) { theme(name); await mermaid.render('diagram', code).catch(() => {}); }
  }
  let busy = null;
  const run = () => (busy ||= (async () => {
    await load();
    for (let list; (list = waiting()).length;) {
      for (const code of new Set(list.map(text))) if (!draw(code)) { await prepare(code); if (!draw(code)) done.set(code, { error: t('Nie udało się narysować diagramu.') }); }
      swap(() => waiting().forEach(show));
      changed();
    }
  })().catch((e) => { console.error(e); toast(e.message); }).finally(() => { busy = null; }));
  // Wołane dla nowego bloku, zanim trafi do dokumentu.
  function mark(el) {
    const list = [...el.querySelectorAll(CODE)];
    if (!list.length) return;
    list.forEach((c) => { if (draw(text(c))) show(c); });
    if (list.some((c) => c.isConnected || !done.has(text(c)))) setTimeout(run);
  }
  // Rysunek dla okna edytora, jako tekst SVG.
  async function svg(code, dark) {
    try {
      await load(); theme(TONES[+dark][1]);
      return { svg: (await mermaid.render('diagram', code)).svg };
    } catch (e) { return { error: String(e?.message || e).trim() }; }
  }
  return { mark, svg, ready: () => (waiting().length ? run() : Promise.resolve()) };
};
