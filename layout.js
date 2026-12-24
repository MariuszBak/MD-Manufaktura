// Powiększenie widoku, skala treści, podział na strony i liczba stron.
'use strict';
window.createLayout = ({ cm, paper, preview, store, blocks, moved }) => {
  const $ = (id) => document.getElementById(id);
  // Liczbę stron daje przeglądarka: kopia dokumentu dzieli się na kolumny wielkości strony A4.
  let pagesTimer = 0, pagesCost = 0;
  // Koniec treści. Podział strony na samym końcu nie zaczyna nowej kartki.
  function lastRect(el) {
    let last = el.lastElementChild;
    while (last && (last.matches('.page-break') || last.querySelector('.page-break') || !last.getClientRects().length)) last = last.previousElementSibling;
    return last && [...last.getClientRects()].pop();
  }
  function pages() {
    clearTimeout(pagesTimer);
    pagesTimer = setTimeout(() => {
      const start = performance.now(), copy = document.createElement('article');
      copy.className = 'paper'; copy.style.setProperty('--print-zoom', outScale());
      for (const b of paper.children) copy.append(b.cloneNode(true));
      const from = paper.querySelectorAll('img');
      copy.querySelectorAll('img').forEach((m, i) => { const n = from[i]; if (n.naturalWidth && !m.hasAttribute('width') && !m.hasAttribute('height')) { m.width = n.naturalWidth; m.height = n.naturalHeight; } });
      copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      // Osobno od karty dokumentu, żeby liczyć także w widoku samego kodu.
      const m = $('measure');
      m.style.cssText = $('sheet').style.cssText; m.dataset.look = $('sheet').dataset.look || ''; m.replaceChildren(copy);
      const box = copy.getBoundingClientRect(), end = lastRect(copy);
      const n = end && cm.getValue().trim() ? Math.floor((end.left - box.left + 1) / box.width) + 1 : 0;
      m.replaceChildren(); drawSheets();
      $('pages').textContent = t('{0} A4', count(n, 'strona', 'strony', 'stron'));
      pagesCost = performance.now() - start;
    }, Math.max(400, pagesCost * 8));
  }
  // ---------- Powiększenie widoku i skala treści ----------
  const STEPS = [50, 60, 70, 75, 80, 90, 100, 110, 125, 150, 175, 200];
  let zoom = 100, size = 100;
  // Wykonuje zmianę układu tak, żeby czytany fragment został w tym samym miejscu.
  function keepPlace(change) {
    const top = preview.getBoundingClientRect().top, hold = blocks().find((b) => b.el.getBoundingClientRect().bottom > top)?.el;
    const r = hold?.getBoundingClientRect(), part = r && r.top < top ? (top - r.top) / r.height : 0, gap = r && r.top >= top ? r.top - top : 0;
    const scrolled = preview.scrollTop > 0;
    change();
    moved(false);
    if (hold && scrolled) { moved(true); const n = hold.getBoundingClientRect(); preview.scrollTop += n.top + part * n.height - top - gap; }
  }
  // Okienko z suwakiem, liczbą i progami. Wspólne dla powiększenia widoku i skali treści.
  function scaler(id, set) {
    const now = $(id + 'Now'), box = $(id + 'Box'), range = box.querySelector('[type=range]'), num = box.querySelector('[type=number]');
    const open = (on) => { box.hidden = !on; now.setAttribute('aria-expanded', on); };
    now.addEventListener('click', () => { open(box.hidden); if (!box.hidden) range.focus(); });
    range.addEventListener('input', () => set(range.value));
    num.addEventListener('change', () => set(num.value || range.value));
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) set(b.dataset.v); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); now.focus(); } });
    addEventListener('pointerdown', (e) => { if (!box.contains(e.target) && !now.contains(e.target)) open(false); });
    return (v) => { range.value = num.value = v; box.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === v)); };
  }
  const percent = (v) => Math.min(200, Math.max(50, Math.round(+v) || 100));

  // Powiększenie widoku: tylko ekran.
  const showZoom = scaler('zoom', setZoom);
  function setZoom(v) {
    zoom = percent(v); store.set('mdedit.zoom', zoom);
    keepPlace(() => { preview.style.setProperty('--zoom', zoom / 100); fitPage(); });
    showZoom(zoom); $('zoomNow').textContent = zoom + '%';
    $('zoomOut').disabled = zoom === 50; $('zoomIn').disabled = zoom === 200;
  }
  const zoomBy = (d) => setZoom((d < 0 ? STEPS.findLast((s) => s < zoom) : STEPS.find((s) => s > zoom)) || zoom);
  $('zoomOut').addEventListener('click', () => zoomBy(-1));
  $('zoomIn').addEventListener('click', () => zoomBy(1));

  // Skala treści: ekran, druk, PDF i liczba stron.
  const showSize = scaler('size', setSize), outScale = () => size / 100;
  function setSize(v) {
    size = percent(v); store.set('mdedit.size', size);
    keepPlace(() => { preview.style.setProperty('--print-zoom', outScale()); fitPage(); });
    showSize(size); $('sizeNow').lastElementChild.textContent = size + '%';
    pages();
  }
  preview.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const d = -e.deltaY * (e.deltaMode ? 33 : 1) / 20;
    if (d) setZoom(zoom + (Math.abs(d) < 1 ? Math.sign(d) : Math.max(-10, Math.min(10, d))));
  }, { passive: false });

  // ---------- Widok bez przerw albo strony ----------
  const canPage = CSS.supports('column-wrap', 'wrap') && CSS.supports('column-height', '1px');
  $('flowNow').hidden = !canPage;
  // Przy 100% kartka mieści się na szerokość. Skala treści zmienia treść, a kartka zostaje.
  function fitPage() {
    if (preview.dataset.flow !== 'pages') return;
    const page = 210 / 25.4 * 96;
    if (preview.clientWidth) preview.style.setProperty('--fit', Math.min(1, (preview.clientWidth - 32) / page));
    drawSheets();
  }
  // Kartki leżą pod dokumentem, więc nie trafiają do edytowanej treści.
  function drawSheets() {
    if (preview.dataset.flow !== 'pages') return;
    const r = paper.getBoundingClientRect(), end = lastRect(paper), box = $('sheets');
    if (!r.width) return;
    // Kartka i odstęp mają razem 297 + 6 mm, górny margines 18 mm.
    const n = end ? Math.max(1, Math.floor(((end.bottom - r.top - 1) / r.width * 210 - 18) / 303) + 1) : 1;
    preview.style.setProperty('--n', n);
    while (box.childElementCount > n) box.lastElementChild.remove();
    while (box.childElementCount < n) box.append(document.createElement('i'));
    [...box.children].forEach((p, i) => { const t = `${i + 1} / ${n}`; if (p.dataset.n !== t) p.dataset.n = t; });
  }
  function setFlow(v) {
    keepPlace(() => { preview.dataset.flow = v; fitPage(); });
    if (v !== 'pages') $('sheets').replaceChildren();
    showFlow();
  }
  const showFlow = () => { $('flowNow').textContent = preview.dataset.flow === 'pages' ? t('Strony A4') : t('Bez przerw'); };
  const pickFlow = (v) => { setFlow(v); store.set('mdedit.flow', v); };
  $('flowNow').addEventListener('click', () => pickFlow(preview.dataset.flow === 'pages' ? 'flow' : 'pages'));
  onLang(() => { showFlow(); pages(); });
  new ResizeObserver(fitPage).observe(preview);
  let sheetsFrame = 0;
  const redraw = () => { cancelAnimationFrame(sheetsFrame); sheetsFrame = requestAnimationFrame(drawSheets); };
  new MutationObserver(redraw).observe(paper, { childList: true, subtree: true, characterData: true });
  paper.addEventListener('load', redraw, true);
  setFlow(canPage && store.get('mdedit.flow') === 'pages' ? 'pages' : 'flow');
  // Dawniej jedna skala mogła dotyczyć też druku. Wtedy staje się skalą treści.
  if (store.get('mdedit.zoomPrint') === '1') { store.set('mdedit.size', store.get('mdedit.zoom') || 100); store.set('mdedit.zoom', 100); }
  store.set('mdedit.zoomPrint', '0');
  setSize(store.get('mdedit.size')); setZoom(store.get('mdedit.zoom'));
  return { setZoom, zoomBy, pickFlow, flow: () => preview.dataset.flow, pages, drawSheets, outScale, canPage };
};
