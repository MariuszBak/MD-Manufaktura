// Okno wyboru obrazu lub celu linku: plik z folderu dokumentu albo adres.
'use strict';
window.createPicker = ({ images, urlFor }) => {
  const lost = (e) => failed(t('Nie udało się otworzyć folderu.'))(e);
  const $ = (id) => document.getElementById(id);
  const dlg = $('ask'), grid = $('askGrid'), search = $('askSearch'), addr = $('askUrl'), text = $('askText'), okBtn = $('askOk');
  const IMG = /\.(png|jpe?g|gif|svg|webp|avif|bmp|ico)$/i, MAX = 200;
  const label = (p) => { try { return decodeURIComponent(p); } catch { return p; } };
  let img = false, tab = 'url', files = null, chosen = '', autoText = false, thumbs = [], turn = 0, timer = 0;

  const value = () => (tab === 'file' ? chosen : urlFor(img, addr.value));
  function check() {
    okBtn.disabled = !value();
    $('askHint').hidden = tab !== 'url' || !addr.value.trim() || !!value();
  }
  function setTab(to) {
    tab = to;
    dlg.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === to));
    $('askFiles').hidden = to !== 'file'; $('askAddress').hidden = to !== 'url';
    if (to === 'file' && !files) scan(); else if (to === 'file') show();
    if (to === 'url') preview();
    check();
    if (to === 'url') addr.focus(); else focusFiles();
  }

  // ---------- Pliki ----------
  const focusFiles = () => (search.parentElement.hidden ? grid.querySelector('.btn') : search)?.focus();
  async function scan() {
    const my = ++turn, f = images.folder();
    files = null;
    $('askFolder').hidden = !f.ok || f.shared; search.parentElement.hidden = !f.ok;
    if (!f.ok) {
      message(f.name ? t('Pliki są w folderze „{0}”.', f.name) : img ? t('Wskaż folder dokumentu, a zobaczysz tu jego obrazy.') : t('Wskaż folder dokumentu, a zobaczysz tu jego pliki.'), f.name ? t('Pokaż pliki') : t('Wskaż folder'));
      return;
    }
    $('askFolder').title = f.name ? t('Folder: {0}. Kliknij, aby zmienić', f.name) : t('Zmień folder');
    message(t('Wczytuję listę plików…'));
    const all = await images.list();
    if (my !== turn || !dlg.open) return;
    files = all.filter((x) => !img || IMG.test(x.name));
    chosen = files.find((x) => label(x.path) === label(chosen))?.path || chosen;
    show();
  }
  function message(msg, button) {
    clear();
    const box = document.createElement('div'), p = document.createElement('p');
    box.className = 'empty'; p.textContent = msg; box.append(p);
    if (button) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.textContent = button;
      b.addEventListener('click', connect); box.append(b);
    }
    grid.replaceChildren(box); $('askMore').hidden = true;
  }
  const connect = () => images.pick().catch(lost);
  function clear() { seen.disconnect(); thumbs.forEach((u) => URL.revokeObjectURL(u)); thumbs = []; }
  // Miniatura wczytuje się dopiero, gdy ją widać.
  const seen = new IntersectionObserver((es) => es.forEach(async (e) => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    try {
      const f = await e.target._file.open();
      if (!e.target.isConnected) return;
      const u = URL.createObjectURL(f); thumbs.push(u);
      const pic = document.createElement('img');
      pic.alt = ''; pic.src = u; e.target.firstElementChild.replaceChildren(pic);
    } catch { /* zostaje ikona */ }
  }), { root: grid });
  function show() {
    if (!files) return;
    clear();
    const q = search.value.trim().toLocaleLowerCase('pl').split(/\s+/).filter(Boolean);
    const hits = files.filter((f) => { const p = label(f.path).toLocaleLowerCase('pl'); return q.every((w) => p.includes(w)); });
    if (!hits.length) { message(q.length ? t('Żaden plik nie pasuje.') : img ? t('W tym folderze nie ma obrazów.') : t('W tym folderze nie ma plików.')); return; }
    grid.replaceChildren(...hits.slice(0, MAX).map((f) => {
      const b = document.createElement('button'), pic = document.createElement('span'), name = document.createElement('b'), dir = document.createElement('small');
      b.type = 'button'; b.className = 'file'; b.title = label(f.path); b._file = f;
      b.setAttribute('aria-pressed', f.path === chosen);
      pic.className = 'thumb'; pic.textContent = (f.name.match(/\.([^.]{1,5})$/) || ['', t('plik')])[1].toUpperCase();
      name.textContent = f.name; dir.textContent = label(f.path).split('/').slice(0, -1).join('/').replace(/^\.\.$/, t('folder wyżej')) || t('obok dokumentu');
      b.append(pic, name, dir);
      if (IMG.test(f.name)) seen.observe(b);
      return b;
    }));
    $('askMore').hidden = hits.length <= MAX;
    $('askMore').textContent = t('Widać {0} z {1} plików. Wpisz fragment nazwy, aby zawęzić listę.', MAX, hits.length);
  }
  function choose(b) {
    chosen = b._file.path;
    grid.querySelectorAll('.file').forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (autoText || !text.value.trim()) { text.value = b._file.name.replace(/\.[^.]+$/, ''); autoText = true; }
    check();
  }
  grid.addEventListener('click', (e) => { const b = e.target.closest('.file'); if (b) choose(b); });
  grid.addEventListener('dblclick', (e) => { if (e.target.closest('.file')) dlg.close('ok'); });
  // Strzałki przechodzą między plikami.
  grid.addEventListener('keydown', (e) => {
    const all = [...grid.querySelectorAll('.file')], i = all.indexOf(e.target);
    if (i < 0) return;
    const cols = all.filter((b) => b.offsetTop === all[0].offsetTop).length;
    const to = all[i + ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key] || NaN)];
    if (to) { e.preventDefault(); to.focus(); choose(to); }
    if (e.key === 'Enter' && e.target._file.path === chosen) { e.preventDefault(); dlg.close('ok'); }
  });
  search.addEventListener('input', show);
  search.addEventListener('keydown', (e) => {
    const first = grid.querySelector('.file');
    if (first && (e.key === 'ArrowDown' || e.key === 'Enter')) { e.preventDefault(); first.focus(); choose(first); }
  });
  $('askFolder').addEventListener('click', () => images.pick(true).catch(lost));
  images.onchange = () => { if (dlg.open) { files = null; if (tab === 'file') { scan(); focusFiles(); } else preview(); } };

  // ---------- Adres ----------
  let shownUrl = '';
  function preview() {
    clearTimeout(timer);
    const box = $('askPreview'), pic = box.querySelector('img'), note = box.querySelector('span');
    box.hidden = !img;
    if (!img) return;
    timer = setTimeout(async () => {
      const u = urlFor(img, addr.value);
      let src = u;
      if (u && !/^(https?:|data:)/i.test(u)) { const f = await images.file(u); src = f ? URL.createObjectURL(f) : ''; }
      if (u !== urlFor(img, addr.value)) return;
      if (shownUrl.startsWith('blob:')) URL.revokeObjectURL(shownUrl);
      shownUrl = src; pic.hidden = true;
      note.textContent = !u ? t('Tu pojawi się podgląd') : src ? t('Wczytuję…') : t('Nie widzę tego pliku w folderze dokumentu');
      if (src) pic.src = src; else pic.removeAttribute('src');
    }, 300);
  }
  const pic = $('askPreview').querySelector('img');
  pic.addEventListener('load', () => { pic.hidden = false; $('askPreview').querySelector('span').textContent = `${pic.naturalWidth} × ${pic.naturalHeight} px`; });
  pic.addEventListener('error', () => { pic.hidden = true; $('askPreview').querySelector('span').textContent = t('Nie udało się wczytać obrazu'); });
  addr.addEventListener('input', () => { check(); preview(); });

  text.addEventListener('input', () => { autoText = false; });
  dlg.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('askCancel').addEventListener('click', () => dlg.close());
  dlg.querySelector('form').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || (e.target !== addr && e.target !== text)) return;
    e.preventDefault(); if (value()) dlg.close('ok');
  });

  // Zwraca { url, text, remove } albo null po anulowaniu.
  return ({ img: isImg, url, text: words }) => {
    img = isImg; files = null; chosen = images.isLocal(url) ? url : ''; autoText = false;
    $('askTitle').textContent = url ? (img ? t('Zmień obraz') : t('Zmień link')) : img ? t('Wstaw obraz') : t('Wstaw link');
    $('askUrlLabel').textContent = img ? t('Adres obrazu lub ścieżka') : t('Adres strony, e-mail lub ścieżka');
    $('askLabel').textContent = img ? t('Opis obrazu') : t('Tekst linku');
    addr.placeholder = img ? t('https://… lub obrazy/plan.png') : 'https://…';
    addr.value = toMarkdown.pretty(url); text.value = words; search.value = '';
    $('askRemove').hidden = !url; $('askRemove').textContent = img ? t('Usuń obraz') : t('Usuń link');
    okBtn.textContent = url ? t('Zapisz') : t('Wstaw'); dlg.returnValue = '';
    dlg.showModal();
    setTab(img && !url ? 'file' : 'url');
    if (tab === 'url') addr.select();
    return new Promise((ok) => dlg.addEventListener('close', () => {
      const v = value();
      turn++; clear(); grid.replaceChildren(); clearTimeout(timer);
      const remove = dlg.returnValue === 'remove';
      ok(remove || (dlg.returnValue && v) ? { url: v, text: text.value.trim(), remove } : null);
    }, { once: true }));
  };
};
