// Pictures of the running app in real Chrome. Run: node server.mjs, then node scripts/shots.mjs <chrome> <folder> [address]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [chrome, out, base = 'http://localhost:4600'] = process.argv.slice(2), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-')), port = 9333;
const p = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page; for (let i = 0; i < 120 && !page; i++) { await sleep(300); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); }
if (!page) { p.kill(); throw new Error('Chrome did not start'); }
const ws = new WebSocket(page.webSocketDebuggerUrl), wait = new Map(), errors = []; let id = 0;
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m.result ?? m); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
await send('Page.enable'); await send('Runtime.enable');
async function shot(name, url, [width, height], theme, steps = '', scale = 1) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: width < 700 });
  await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: base + url }); await sleep(700);
  await js(`localStorage.tlTheme='${theme}'`); await send('Page.reload'); await sleep(600);
  for (let i = 0; i < 50; i++) { await sleep(300); if (await js(`document.readyState==='complete' && (!document.getElementById('decision') || document.querySelectorAll('#p-evidence tr').length>5)`)) break; }
  if (steps) await js(steps); await sleep(900);
  const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 88 }); fs.writeFileSync(path.join(out, `${name}.webp`), Buffer.from(data, 'base64'));
  console.log(name, 'past the right edge:', await js(`Math.max(...[...document.querySelectorAll('header, main, main > *, h1')].map((e) => e.getBoundingClientRect().right)) - ${width}`), 'small targets:', await js(`[...document.querySelectorAll('button,a,input')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.height<24}).length`));
}
const click = (s) => `document.querySelector('${s}').click();`, pause = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
await shot('desk', '/desk#%5EIXIC/1d', [1440, 900], 'light');
await shot('desk-dark', '/desk#GC=F/1d', [1440, 900], 'dark', `(async()=>{${click('#scan')}${pause(7000)}})()`);
await shot('robots', '/desk#AAPL/1d', [1440, 900], 'light', `(async()=>{${click('#t-robots')}${click('#p-robots .main')}${pause(6500)}})()`);
await shot('century', '/desk#%5EGSPC/1mo', [1440, 900], 'dark', `(async()=>{${click('#t-history')}${pause(1500)}})()`);
await shot('connect', '/desk#BTCUSDT/1h', [1440, 900], 'light', click('#connect'));
await shot('phone', '/desk#BTCUSDT/1d', [390, 844], 'dark', '', 2);
await shot('phone-decision', '/desk#%5EIXIC/1d', [390, 844], 'light', click('[data-go=side]'), 2);
if (fs.existsSync('web/index.html')) { await shot('home', '/', [1440, 900], 'light', pause(1).replace('await ', '')); await shot('home-phone', '/', [390, 844], 'light', '', 2); }
console.log('page errors:', errors.length ? errors : 'none'); ws.close(); p.kill(); await sleep(300); fs.rmSync(profile, { recursive: true, force: true });
