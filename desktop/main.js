// Okno aplikacji na komputer. Sama aplikacja to index.html, ten sam co w przeglądarce.
'use strict';
const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require('electron');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const DOC = /\.(md|markdown|txt)$/i;
const IMG = /\.(png|jpe?g|gif|svg|webp|avif|bmp|ico)$/i;
const mac = process.platform === 'darwin';
// id -> ścieżka. Strona czyta i zapisuje tylko pliki otwarte przez system, bo zna same id.
// Lista przetrwa ponowne uruchomienie, żeby przywrócone karty dalej wskazywały swoje pliki.
const opened = new Map();
const LIST = () => path.join(app.getPath('userData'), 'otwarte.json');
// Pliki i foldery wskazane w oknach wyboru. Strona zna tylko ich nazwy, ścieżkę ustala ten proces.
const files = new Set(), dirs = new Set();
const waiting = [];
let win = null, ready = false;

const fromArgs = (argv, cwd) => argv.slice(1).filter((a) => !a.startsWith('-') && DOC.test(a)).map((a) => path.resolve(cwd, a));

function openDoc(file) {
  if (!ready) { waiting.push(file); if (!win && app.isReady()) createWindow(); return; }
  let id = [...opened].find(([, p]) => p === file)?.[0];
  if (!id) {
    id = randomUUID(); opened.set(id, file);
    while (opened.size > 200) opened.delete(opened.keys().next().value);
    try { writeFileSync(LIST(), JSON.stringify([...opened])); } catch (e) { console.error(e); }
  }
  win.webContents.send('open', { id, name: path.basename(file), path: file });
}

// ---------- Położenie okna ----------
const PLACE = () => path.join(app.getPath('userData'), 'okno.json');
let place = { keep: true };
const savePlace = () => { try { writeFileSync(PLACE(), JSON.stringify(place)); } catch (e) { console.error(e); } };
function readPlace() {
  try {
    const p = JSON.parse(readFileSync(PLACE(), 'utf8')), box = (b) => (b && ['x', 'y', 'width', 'height'].every((k) => Number.isInteger(b[k])) ? b : null);
    place = { keep: p.keep !== false, bounds: box(p.bounds), area: box(p.area), max: p.max === true };
  } catch { /* pierwsze uruchomienie */ }
}
function keepPlace() {
  if (!place.keep || !win) return;
  const bounds = win.getNormalBounds();
  place = { keep: true, bounds, area: screen.getDisplayMatching(win.isMaximized() ? win.getBounds() : bounds).workArea, max: win.isMaximized() };
  savePlace();
}
// Ten sam monitor co ostatnio: dokładnie to samo miejsce. Inny układ, ale belka okna widoczna: okno dosunięte do ekranu.
// Gdy tamtego obszaru już nie ma, zostaje sam rozmiar, a okno staje na środku głównego monitora.
function whereToOpen() {
  const b = place.keep && place.bounds, a = place.area;
  if (!b) return { width: 1360, height: 860 };
  const areas = screen.getAllDisplays().map((d) => d.workArea);
  if (a && areas.some((w) => ['x', 'y', 'width', 'height'].every((k) => w[k] === a[k]))) return b;
  const seen = (w) => Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x);
  const near = areas.filter((w) => seen(w) >= 100 && b.y >= w.y - 10 && b.y + 40 <= w.y + w.height).sort((p, q) => seen(q) - seen(p))[0];
  const on = near || screen.getPrimaryDisplay().workArea, width = Math.min(b.width, on.width), height = Math.min(b.height, on.height);
  const into = (v, from, room) => Math.round(Math.max(from, Math.min(v, from + room)));
  return near ? { width, height, x: into(b.x, on.x, on.width - width), y: into(b.y, on.y, on.height - height) } : { width, height };
}
ipcMain.handle('keep', (e, on) => {
  if (e.sender === win?.webContents && typeof on === 'boolean') { place = { keep: on }; savePlace(); }
  return place.keep;
});

function createWindow() {
  const box = whereToOpen(), max = place.keep && place.max;
  win = new BrowserWindow({
    ...box, minWidth: 420, minHeight: 480, show: false, backgroundColor: '#F6F6F2',
    // Górną belkę rysuje strona, a system dokłada do niej tylko przyciski okna.
    titleBarStyle: 'hidden', ...(mac ? { trafficLightPosition: { x: 14, y: 13 } } : { titleBarOverlay: { color: '#F6F6F2', symbolColor: '#161815', height: 39 } }),
    ...(process.platform === 'linux' && { icon: path.join(__dirname, 'icon.png') }),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  const page = win.webContents;
  // Na monitorze z inną skalą system liczy rozmiar dopiero po ustawieniu okna, stąd drugi raz.
  if (box.x !== undefined) win.setBounds(box);
  win.once('ready-to-show', () => { if (max) win.maximize(); win.show(); });
  win.on('close', keepPlace);
  win.on('session-end', keepPlace); // Windows: zamknięcie systemu bez zamykania okna
  win.on('closed', () => { win = null; ready = false; });
  // Linki otwiera domyślna przeglądarka, a okno nigdy nie opuszcza aplikacji.
  page.setWindowOpenHandler(({ url }) => { if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  page.on('will-navigate', (e) => e.preventDefault());
  // Uchwyt pliku ma tylko to, co wskazano w aplikacji, więc zgoda jest od razu, także po ponownym uruchomieniu.
  const ALLOWED = ['fileSystem', 'clipboard-read', 'clipboard-sanitized-write'];
  page.session.setPermissionRequestHandler((_, name, done) => done(ALLOWED.includes(name)));
  page.session.setPermissionCheckHandler((_, name, origin, d) => { if (name === 'fileSystem' && d?.filePath) (d.isDirectory ? dirs : files).add(d.filePath); return ALLOWED.includes(name); });
  // Chrome blokuje całe Dokumenty, Pulpit czy dysk. Tu to zwykły wybór. Foldery systemowe zostają zablokowane.
  page.session.on('file-system-access-restricted', (_, d, answer) => {
    const own = d.path === path.parse(d.path).root || ['home', 'desktop', 'documents', 'downloads', 'music', 'pictures', 'videos'].some((k) => { try { return app.getPath(k) === d.path; } catch { return false; } });
    if (!own) page.send('blocked');
    answer(own ? 'allow' : 'deny');
  });
  win.loadFile(path.join(__dirname, '..', 'index.html'));
}

const known = (e, id) => {
  if (e.sender !== win?.webContents || !opened.has(id)) throw new Error('Nieznany plik');
  return opened.get(id);
};
ipcMain.handle('read', async (e, id) => { const p = known(e, id); return { data: await fs.readFile(p), time: Math.floor((await fs.stat(p)).mtimeMs) }; });
ipcMain.handle('write', (e, id, text) => fs.writeFile(known(e, id), String(text), 'utf8'));
ipcMain.on('ready', (e) => { if (e.sender === win?.webContents) { ready = true; waiting.splice(0).forEach(openDoc); } });

// Obraz podany w dokumencie ścieżką względną.
ipcMain.handle('near', async (e, id, rel) => {
  let p = String(rel).split(/[?#]/)[0];
  try { p = decodeURIComponent(p); } catch { /* zostaje surowa */ }
  const file = path.resolve(path.dirname(known(e, id)), p);
  if (!IMG.test(file) || path.isAbsolute(p) || file.startsWith('\\\\') !== known(e, id).startsWith('\\\\')) throw new Error('To nie jest obraz obok dokumentu');
  return { data: await fs.readFile(file), time: Math.floor((await fs.stat(file)).mtimeMs), name: path.basename(file) };
});
// Pełna ścieżka wskazanego pliku. Przy dwóch folderach o tej samej nazwie rozstrzyga rozmiar i czas zmiany, a gdy to za mało, wynik jest pusty.
async function locate(e, { name, at, size, time }) {
  if (e.sender !== win?.webContents) return '';
  if (at && !at.every((s) => typeof s === 'string' && s && !/[\\/]/.test(s) && s !== '.' && s !== '..')) return '';
  const found = [];
  for (const p of at ? dirs : files) {
    if ((path.basename(p) || p) !== name) continue;
    const file = at ? path.join(p, ...at) : p, s = await fs.stat(file).catch(() => null);
    if (s?.isFile() && s.size === size && Math.abs(s.mtimeMs - time) < 2) found.push(file);
  }
  return found.length === 1 ? found[0] : '';
}
ipcMain.handle('locate', locate);
ipcMain.handle('trash', async (e, what) => {
  const file = what?.at && await locate(e, what);
  if (!file) throw new Error('Nie znaleziono pliku na dysku');
  await shell.trashItem(file);
});
ipcMain.on('chrome', (e, color, symbolColor) => {
  if (e.sender !== win?.webContents || ![color, symbolColor].every((c) => /^#[0-9a-f]{6}$/i.test(c))) return;
  win.setBackgroundColor(color);
  if (!mac) win.setTitleBarOverlay({ color, symbolColor, height: 39 });
});

// macOS: menu aplikacji trafia do systemowego paska. Treść przysyła strona, żeby była jedna dla obu miejsc.
const ROLES = { 'edit.cut': 'cut', 'edit.copy': 'copy', 'edit.paste': 'paste' };
const entry = (it) => {
  if (it === '-') return { type: 'separator' };
  if (it.head) return { label: String(it.head), enabled: false };
  if (ROLES[it.id]) return { role: ROLES[it.id], label: String(it.label) };
  return {
    label: String(it.label), enabled: it.enabled !== false,
    ...(it.key && { accelerator: String(it.key).replace('Ctrl+', 'CmdOrCtrl+').replace(/\+=$/, '+Plus') }),
    ...(it.check !== undefined && it.check !== null && { type: it.radio ? 'radio' : 'checkbox', checked: !!it.check }),
    click: () => win?.webContents.send('menu', it.id),
  };
};
const setMenu = (list) => Menu.setApplicationMenu(Menu.buildFromTemplate([
  { role: 'appMenu' }, ...list.map((m) => ({ label: String(m.label), submenu: m.items.map(entry) })), { role: 'windowMenu' },
]));
ipcMain.on('menu', (e, list) => { if (mac && e.sender === win?.webContents) setMenu(list); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_, argv, cwd) => {
    fromArgs(argv, cwd).forEach(openDoc);
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.on('open-file', (e, file) => { e.preventDefault(); openDoc(file); }); // macOS
  app.on('window-all-closed', () => { if (!mac) app.quit(); });
  app.on('activate', () => { if (!win) createWindow(); });
  app.whenReady().then(() => {
    // Windows i Linux: menu jest w belce aplikacji.
    if (mac) setMenu([]); else Menu.setApplicationMenu(null);
    readPlace();
    try { for (const [id, file] of JSON.parse(readFileSync(LIST(), 'utf8'))) opened.set(id, file); } catch { /* pierwsze uruchomienie */ }
    waiting.push(...fromArgs(process.argv, process.cwd()));
    createWindow();
  });
}
