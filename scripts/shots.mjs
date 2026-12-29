// Pictures of the running app in real Chrome. Run: node server.mjs, then node scripts/shots.mjs <chrome> <folder> [address]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [chrome, out, base = 'http://localhost:4600'] = process.argv.slice(2), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-')), port = 9300 + (process.pid % 600);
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
const ORDER = (t) => `document.getElementById('question').value=${JSON.stringify(t)};document.getElementById('ask').requestSubmit();`, only = process.argv.slice(5);
/** Opens a page fresh, waits until nothing is loading, does the steps and saves a picture. */
async function shot(name, url, [width, height], theme, { at, steps = '', wait = 0, scale = 1 } = {}) {
  if (only.length && !only.includes(name)) return;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: width < 700 });
  await send('Page.navigate', { url: `${base}/mark.svg` }); await sleep(400); await js(`localStorage.clear();localStorage.tlTheme='${theme}';${at ? `localStorage.tlAt=${at};` : ''}`); await send('Page.navigate', { url: base + url });
  const settle = async () => { for (let i = 0; i < 45; i++) { await sleep(400); if (await js(`document.readyState==='complete' && !document.querySelector('.load,.step') && (!document.getElementById('grid') || document.querySelectorAll('.grid-stack-item').length>0)`)) break; } };
  await settle(); if (steps) { await js(steps); await sleep(600); await settle(); } await sleep(900 + wait);
  const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 88 }); fs.writeFileSync(path.join(out, `${name}.webp`), Buffer.from(data, 'base64'));
  console.log(name, 'past the right edge:', await js(`Math.max(0,...[...document.querySelectorAll('header, main, #agent, h1')].map((e) => Math.round(e.getBoundingClientRect().right - ${width})))`), 'still loading:', await js(`[...document.querySelectorAll('.load')].map((e) => e.closest('.grid-stack-item')?.querySelector('h2').textContent + ': ' + e.textContent).join('; ') || 'none'`));
}
if (only.includes('live')) {
  for (const width of [1300,390]) for (const lang of ['en','fa']) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<700});
    await send('Page.navigate',{url:base+'/live?lang='+lang});
    await sleep(600);
    for (let i=0;i<35 && !await js("document.querySelector('#tools')?.hidden === false");i++) await sleep(500);
    const ok = await js(`(() => {
      if (document.documentElement.lang !== '${lang}' || document.querySelector('#tools')?.hidden !== false) return false;
      const crew=document.querySelectorAll('#crew button');
      if(crew.length!==5 || document.documentElement.dir!==(document.documentElement.lang==='fa'?'rtl':'ltr')) return false;
      const clickAction=i=>document.querySelectorAll('#actions button')[i].click();
      const undo=()=>document.querySelector('#undo').click();
      const result=()=>document.querySelector('#result').textContent;
      crew[0].click();
      clickAction(6);
      if(!document.querySelector('#ink [stroke-dasharray="2 4"]')) return false;
      undo();
      if(document.querySelector('#ink [stroke-dasharray="2 4"]')) return false;
      crew[1].click();
      if(!document.querySelector('#actions button')) return false;
      crew[2].click(); clickAction(0);
      if(!result().includes('UTC')) return false;
      undo();
      crew[3].click(); document.querySelector('#actions input').value='2'; clickAction(0);
      if(!result().includes('USDT')) return false;
      undo();
      crew[4].click(); document.querySelector('#actions input').value='Demo';clickAction(0);
      if(!result().includes('Demo')) return false;
      undo();
      document.querySelector('#away').click();
      if(crew[4].querySelector('svg').style.visibility!=='hidden') return false;
      crew[4].click();
      if(crew[4].querySelector('svg').style.visibility==='hidden') return false;
      crew[0].click();
      document.querySelector('#settings').click();
      const panel=document.querySelector('#router');
      if(!panel.open || panel.scrollWidth>panel.clientWidth) return false;
      panel.querySelector('button').click();
      const toggle=document.querySelector('#toggle'), robot=document.querySelector('#robot');
      if(robot.hidden) toggle.click();
      toggle.click();
      if(!robot.hidden) return false;
      toggle.click();
      for(const b of document.querySelectorAll('#lines button:not([hidden])')) {
        b.click();
        if(b.getAttribute('aria-pressed')!=='true') return false;
      }
      const replies=new Set();
      for(const b of document.querySelectorAll('#questions button')) {
        b.click();
        replies.add(document.querySelector('#answer').textContent);
      }
      return replies.size===3 && !robot.hidden && document.querySelectorAll('#ink line').length>=3 &&
        document.documentElement.scrollWidth<=innerWidth;
    })()`);
    const {data}=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(out,`live-${lang}-${width}.png`),Buffer.from(data,'base64'));
    console.log('live',lang,width,ok?'passed':'failed');
    if (!ok || errors.length) process.exitCode=1;
  }
}
await shot('today', '/desk', [1600, 1000], 'dark', { at: 0, steps: ORDER('امروز ۱۰ دقیقه وقت دارم، چی بزنم؟') });
await shot('world', '/desk', [1600, 1000], 'dark', { at: 1, steps: ORDER('forecast bitcoin'), wait: 5000 });
await shot('iran', '/desk', [1600, 1000], 'light', { at: 2, steps: ORDER('حباب سکه چقدره؟') });
await shot('economy', '/desk', [1600, 1000], 'light', { at: 3 });
await shot('boxes', '/desk', [1600, 1000], 'dark', { at: 1, steps: "document.getElementById('add').click();" });
await shot('settings', '/desk', [1600, 1000], 'dark', { at: 1, steps: "document.getElementById('gear2').click();[...document.querySelectorAll('.designs button')].find((b) => b.textContent === 'Glass').click();", wait: 5000 });
await shot('phone-tools', '/desk', [390, 844], 'dark', { scale: 2, steps: "document.querySelector('[data-go=side]').click();", wait: 4000 });
await shot('phone', '/desk', [390, 844], 'dark', { scale: 2 });
await shot('arena', '/arena', [1600, 1000], 'dark', { wait: 9000 });
await shot('traders', '/traders', [1600, 1000], 'dark', { wait: 2500 });
await shot('seer', '/seer', [1600, 1000], 'dark', { wait: 9000 });
await shot('seer-phone', '/seer', [390, 844], 'dark', { scale: 2, wait: 9000 });
await shot('arena-phone', '/arena', [390, 844], 'dark', { scale: 2, wait: 9000 });
if (fs.existsSync('web/index.html')) { await shot('home', '/', [1440, 900], 'light'); await shot('home-phone', '/', [390, 844], 'light', { scale: 2 }); }
console.log('page errors:', errors.length ? errors : 'none'); ws.close(); p.kill(); await sleep(300); fs.rmSync(profile, { recursive: true, force: true });
