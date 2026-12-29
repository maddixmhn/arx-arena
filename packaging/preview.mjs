// Stage v1.0.0 arena.deb first. Pass the Chrome path and an output directory.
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
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
const server = createServer((req,res)=>{
  const name = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  if (!/^[\w./-]+$/.test(name) || name.includes('..')) return res.writeHead(400).end();
  const type = {js:'text/javascript',mjs:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'}[name.split('.').pop()];
  fs.readFile('packaging/dist/'+name,(err,data)=>err ? res.writeHead(404).end() :
    res.writeHead(200,{'Content-Type':type || 'application/octet-stream'}).end(data));
});
try {
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.calls=0;
    window.__TAURI__={core:{invoke:async()=>{if(++calls===1) throw Error()}}};
    const original=window.fetch;
    window.fetch=(url,options)=>String(url).startsWith('https://api.github.com/') ?
      Promise.resolve(Response.json({tag_name:'v1.1.0',body:'Demo release. The chart opens at startup.',
        assets:[{name:'arena.deb',digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/maddixmhn/arx-arena/releases/download/v1.1.0/arena.deb'}]})) :
      String(url).startsWith('https:') ? Promise.resolve(new Response('',{status:503})) : original(url,options);`});
  for (const width of [1300,390]) for (const lang of ['en','fa']) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<700});
    await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?lang='+lang});
    await sleep(900);
    const d = "document.querySelector('#arx-update')";
    assert.equal(await js(d+'.dir'),lang==='fa'?'rtl':'ltr',JSON.stringify(errors));
    assert.equal(await js(d+'.scrollWidth <= '+d+'.clientWidth'),true);
    fs.writeFileSync(path.join(out,width+lang+'.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
    await js(d+".querySelector('button').click()");
    assert.equal(await js('calls'),0);
    assert.equal(await js(d+'.open'),false);
    await js(d+".showModal();"+d+".querySelector('button:last-child').click()");
    assert.equal(await js(d+".querySelector('div').textContent.length>0 && calls===1"),true);
    await js(d+".querySelector('button:last-child').click()");
    assert.equal(await js('calls===2 && !'+d+'.open'),true);
    console.log(width,lang,'passed');
  }
  assert.deepEqual(errors,[]);
} finally { ws.close(); p.kill(); server.closeAllConnections(); server.close(); }
