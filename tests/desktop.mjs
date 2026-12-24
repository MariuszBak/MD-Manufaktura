// Test programu na komputer: node tests/desktop.mjs [ścieżka do programu]. Bez ścieżki uruchamia wersję z node_modules.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), given = process.argv[2];
const exe = given || createRequire(import.meta.url)('electron'), pre = given ? [] : [root];
// Folder próbny leży poza AppData, bo tam aplikacja nie otwiera folderów.
const dir = fs.mkdtempSync(path.join(root, 'node_modules', '.mdpulpit-')), at = (...p) => path.join(dir, ...p), wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(at('Projekt', 'obrazy'), { recursive: true });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
fs.writeFileSync(at('Projekt', 'obrazy', 'plan.png'), png); fs.writeFileSync(at('plan.png'), png);
fs.writeFileSync(at('Zażółć.md'), '# Gęślą\r\n\r\n![p](plan.png)\r\n'); fs.writeFileSync(at('drugi.md'), '# Drugi\n');
fs.writeFileSync(at('Projekt', 'A.md'), '# A\n\n![p](obrazy/plan.png)\n'); fs.writeFileSync(at('Projekt', 'B.md'), '# B\n');
let bad = 0;
const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'OK   ' : (process.env.CI ? '::error::' : '') + 'FAIL ') + n + (c ? '' : ' => ' + JSON.stringify(x))); };
const mac = process.platform === 'darwin'; // macOS ma własne przyciski okna i menu w systemowym pasku

async function start(...files) {
  const prof = at('profil'), portFile = path.join(prof, 'DevToolsActivePort');
  fs.rmSync(portFile, { force: true });
  const p = spawn(exe, [...pre, `--user-data-dir=${prof}`, '--remote-debugging-port=0', ...files], { stdio: 'ignore' });
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await wait(150);
  let tab;
  for (let i = 0; i < 60 && !tab; i++) { await wait(150); try { tab = (await (await fetch(`http://127.0.0.1:${fs.readFileSync(portFile, 'utf8').split('\n')[0]}/json`)).json()).find((x) => x.type === 'page'); } catch { /* jeszcze startuje */ } }
  const ws = new WebSocket(tab.webSocketDebuggerUrl), calls = {}, errors = [];
  await new Promise((r) => { ws.onopen = r; });
  let n = 0;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) calls[d.id](d); else if (d.method === 'Runtime.exceptionThrown' || (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error')) errors.push(JSON.stringify(d.params).slice(0, 400)); };
  const send = (method, params = {}) => new Promise((r) => { calls[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => { const { result: r } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); return r.exceptionDetails ? 'WYJĄTEK ' + r.exceptionDetails.exception?.description : r.result.value; };
  await send('Runtime.enable');
  for (let i = 0; i < 100 && !await run('document.documentElement.dataset.ready'); i++) await wait(100);
  await wait(900);
  return { p, send, run, errors, async stop() { const gone = new Promise((r) => p.on('exit', r)); await run('setTimeout(()=>close(),50)&&1'); await Promise.race([gone, wait(4000).then(() => p.kill())]); ws.close(); } };
}
const TABS = `[...document.querySelectorAll('.tab')].map(e=>e.textContent+(e.classList.contains('dirty')?'!':'')).join('|')`, CM = `document.querySelector('.CodeMirror').CodeMirror`;
const IMG = `(document.querySelector('#paper img')?.naturalWidth||0)`;
try {
  let a = await start(at('Zażółć.md'));
  await a.run(`localStorage.setItem('mdedit.lang','pl')`);
  ok('plik z argumentu', await a.run(`${TABS}`) === 'Zażółć.md', await a.run(TABS)); ok('obraz obok pliku', await a.run(IMG) === 10, await a.run(IMG));
  if (!mac) {
  ok('belka okna', await a.run(`navigator.windowControlsOverlay?.visible&&document.querySelector('.titlebar').getBoundingClientRect().top===0`) === true);
  const gap = await a.run(`innerWidth-navigator.windowControlsOverlay.getTitlebarAreaRect().right`), free = await a.run(`innerWidth-document.getElementById('searchTop').getBoundingClientRect().right`);
  ok('przyciski okna nie zasłaniają wyszukiwarki', gap > 80 && free > gap, [gap, free]);
  }
  await a.run(`${CM}.replaceRange(' X',{line:0,ch:7});new Promise(r=>setTimeout(r,400)).then(()=>mdApp.run('file.save'))`); await wait(300);
  ok('zapis z CRLF', fs.readFileSync(at('Zażółć.md'), 'utf8') === '# Gęślą X\r\n\r\n![p](plan.png)\r\n', fs.readFileSync(at('Zażółć.md'), 'utf8'));
  ok('obcy plik', await a.run(`desktop.read('x').then(()=>1,()=>'odmowa')`) === 'odmowa'); ok('obok tylko obrazy', await a.run(`desktop.near(mdApp.tabs.cur.handle.desk,'drugi.md').then(()=>1,()=>'odmowa')`) === 'odmowa');
  // drugi plik trafia do nowej karty tego samego okna
  const q = spawn(exe, [...pre, `--user-data-dir=${at('profil')}`, at('drugi.md')], { stdio: 'ignore' }); await new Promise((r) => q.on('exit', r)); await wait(900);
  ok('drugi plik w nowej karcie', await a.run(TABS) === 'Zażółć.md|drugi.md', await a.run(TABS));
  // folder upuszczony na okno
  const data = { items: [], files: [at('Projekt')], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await a.send('Input.dispatchDragEvent', { type, x: 600, y: 300, data });
  await wait(1200);
  const TREE = `[...document.querySelectorAll('.node')].map(e=>e.textContent).join('|')`, pick = (n) => a.run(`[...document.querySelectorAll('.node')].find(e=>e.textContent==='${n}').click()`);
  ok('folder', await a.run(TREE) === 'obrazy|A.md|B.md', await a.run(TREE));
  await pick('A.md'); await wait(600); ok('plik z folderu z obrazem', await a.run(IMG) === 10, await a.run(TABS));
  await a.run(`${CM}.replaceRange('b',{line:0,ch:3});new Promise(r=>setTimeout(r,400)).then(()=>mdApp.run('file.save'))`); await wait(300);
  ok('zapis w folderze', fs.readFileSync(at('Projekt', 'A.md'), 'utf8').startsWith('# Ab\n'), fs.readFileSync(at('Projekt', 'A.md'), 'utf8'));
  ok('ścieżka pliku', await a.run(`mdApp.tabs.cur.path`) === at('Projekt', 'A.md'), await a.run(`mdApp.tabs.cur.path`));
  ok('ścieżka poza folderem', await a.run(`desktop.locate({name:'Projekt',at:['..','drugi.md'],size:8,time:0})`) === '' && await a.run(`desktop.trash({name:'Projekt',at:['..','drugi.md']}).then(()=>1,()=>'odmowa')`) === 'odmowa');
  const one = { items: [], files: [at('drugi.md')], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await a.send('Input.dispatchDragEvent', { type, x: 600, y: 300, data: one });
  await wait(700); ok('upuszczony plik ma już kartę', await a.run(TABS) === 'Zażółć.md|drugi.md|A.md' && await a.run('mdApp.tabs.cur.name') === 'drugi.md', await a.run(TABS));
  const s = spawn(exe, [...pre, `--user-data-dir=${at('profil')}`, at('Projekt', 'A.md')], { stdio: 'ignore' }); await new Promise((r) => s.on('exit', r)); await wait(700);
  ok('ten sam plik nie otwiera się dwa razy', await a.run(TABS) === 'Zażółć.md|drugi.md|A.md', await a.run(TABS));
  await a.run(`mdApp.run('file.new');${CM}.replaceSelection('szkic')`); await wait(700);
  if (!mac) ok('skrót Ctrl+N w menu', await a.run(`document.querySelector('#menubar button').click(),document.getElementById('menu').textContent.includes('Ctrl+N')`) === true);
  await a.run(`mdApp.run('theme.dark')`); await wait(300);
  if (process.env.SHOT) { console.log('PID', a.p.pid); await wait(6000); }
  await a.run(`location.href='file:///C:/Windows/win.ini'`); await wait(300); ok('okno nie opuszcza aplikacji', (await a.run('location.pathname')).endsWith('index.html'));
  ok('konsola czysta', !a.errors.length, a.errors); await a.stop();
  // ponowne uruchomienie
  a = await start(); await wait(500);
  ok('karty wracają', await a.run(TABS) === 'Zażółć.md|drugi.md|A.md|Bez nazwy!', await a.run(TABS)); ok('szkic wraca', await a.run(`${CM}.getValue()`) === 'szkic', await a.run(`${CM}.getValue()`));
  ok('folder po ponownym uruchomieniu', await a.run(TREE) === 'obrazy|A.md|B.md', await a.run(TREE));
  await a.run(`mdApp.tabs.activate(mdApp.tabs.list[0]);${CM}.replaceRange('Y',{line:0,ch:9});new Promise(r=>setTimeout(r,400)).then(()=>mdApp.run('file.save'))`); await wait(500);
  ok('zapis po ponownym uruchomieniu', fs.readFileSync(at('Zażółć.md'), 'utf8').startsWith('# Gęślą XY'), fs.readFileSync(at('Zażółć.md'), 'utf8'));
  // plik próbny B.md trafia do kosza systemu
  await a.run(`[...document.querySelectorAll('.node')].find(e=>e.textContent==='B.md').dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}))`); await wait(500);
  ok('pytanie o kosz', (await a.run(`document.getElementById('msgText').textContent`)).includes('kosza')); await a.run(`document.querySelector('#msgRow button[value=ok]').click()`); await wait(1500);
  ok('plik w koszu', !fs.existsSync(at('Projekt', 'B.md')) && await a.run(TREE) === 'obrazy|A.md', await a.run(`document.getElementById('toast').textContent`));
  ok('konsola czysta po starcie', !a.errors.length, a.errors); await a.stop();
} catch (e) { bad++; console.log((process.env.CI ? '::error::' : '') + 'BŁĄD', e.stack?.replace(/\n/g, ' ')); }
await wait(500); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* katalog tymczasowy */ }
process.exit(bad ? 1 : 0);
