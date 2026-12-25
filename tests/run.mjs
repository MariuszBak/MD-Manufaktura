// Testy w prawdziwej przeglądarce (Chrome bez okna). Uruchomienie: node tests/run.mjs [nazwa...]
// Każdy plik tests/*.js działa wewnątrz strony aplikacji. Ma do dyspozycji ok(nazwa, warunek, szczegóły), wait(ms) i shot(nazwa).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Testy folder-* chodzą po http://127.0.0.1, bo tylko tam Chrome daje stronie prywatny folder, który udaje folder z dysku.
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer((q, r) => { try { const p = decodeURIComponent(q.url.split('?')[0]); r.setHeader('content-type', TYPE[p.split('.').pop()] || 'application/octet-stream'); r.end(readFileSync(join(HERE, '..', p))); } catch { r.statusCode = 404; r.end(); } });
const HERE = dirname(fileURLToPath(import.meta.url)), PAGE = pathToFileURL(resolve(HERE, '../index.html')).href;
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
// Serwery GitHuba są wolniejsze: czekamy tam dłużej i uruchamiamy mniej stron naraz. SLOW=4 spowalnia przeglądarkę, żeby to sprawdzić u siebie.
const CI = !!process.env.CI, SLOW = +process.env.SLOW || 0;
const HELP = `window.L=[];window.ok=(n,c,x)=>{L.push((c?'OK   ':'FAIL ')+n+(c?'':' => '+JSON.stringify(x)))};window.wait=(ms)=>new Promise(r=>setTimeout(r,ms*${CI ? 3 : 1}));
addEventListener('error',e=>L.push('ERR '+e.message+' '+e.filename+':'+e.lineno));addEventListener('unhandledrejection',e=>L.push('REJ '+e.reason+(e.reason?.stack||'')));`;

export async function browser({ width = 1440, height = 900, scale = 1, online = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'mdtest-'));
  const p = spawn(CHROME, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', ...(online ? [] : ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']), `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  const file = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 100));
  const port = readFileSync(file, 'utf8').split('\n')[0];
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), calls = new Map(), on = {};
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const c = calls.get(d.id); calls.delete(d.id); d.error ? c[1](new Error(d.error.message)) : c[0](d.result); } else on[d.method]?.(d.params); };
  const send = (method, params = {}) => new Promise((a, b) => { calls.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const load = async (before = '', url = PAGE) => {
    if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
    const done = new Promise((r) => { on['Page.loadEventFired'] = r; });
    await send('Page.navigate', { url }); await done; for (let i = 0; i < 100 && !await run('document.documentElement.dataset.ready'); i++) await new Promise((r) => setTimeout(r, 50));
  };
  const shot = async (path) => writeFileSync(path, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const close = async () => { const gone = new Promise((r) => p.on('exit', r)); await send('Browser.close').catch(() => {}); await gone; try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* katalog tymczasowy */ } };
  return { send, run, load, shot, close, on };
}

async function test(name) {
  const b = await browser();
  if (SLOW) await b.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  const js = (/^(visual|folder)/.test(name) ? readFileSync(join(HERE, `lib/${name.split('-')[0]}.js`), 'utf8') : '') + readFileSync(join(HERE, name + '.js'), 'utf8');
  try {
    // Ustawienia początkowe można podać w pierwszym wierszu testu: //! kod
    await b.load(`try{localStorage.getItem('mdedit.lang')||localStorage.setItem('mdedit.lang','pl');${js.match(/^\/\/!(.*)/)?.[1] || ''}}catch(e){}` + HELP, name.startsWith('folder') ? `http://127.0.0.1:${server.address().port}/index.html` : PAGE);
    b.on['Runtime.bindingCalled'] = ({ payload }) => b.shot(payload);
    await Promise.race([b.run(`(async()=>{try{${js}\n}catch(e){L.push('EXC '+e.stack)}})()`), new Promise((_, no) => setTimeout(() => no(new Error('przekroczony czas')), CI ? 300000 : 110000))]).catch((e) => b.run(`L.push(${JSON.stringify('EXC ' + e.message)})`));
    return await b.run('L');
  } catch (e) { return ['EXC ' + e.stack]; } finally { await b.close(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(HERE).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3));
  let bad = 0;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const queue = [...names], one = async (n) => {
    const lines = await test(n), wrong = lines.filter((l) => !/^(OK|---)/.test(l));
    bad += wrong.length;
    console.log([`${n}: ${lines.filter((l) => l.startsWith('OK')).length} dobrze, ${wrong.length} źle`, ...wrong.map((l) => (process.env.CI ? '::error::' : '  ') + l.slice(0, 700))].join('\n'));
  };
  await Promise.all(Array.from({ length: CI ? 3 : names.length }, async () => { while (queue.length) await one(queue.shift()); }));
  process.exit(bad ? 1 : 0);
}
