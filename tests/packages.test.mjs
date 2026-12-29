import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {checksum} from '../packaging/checksums.mjs';
import {offer, newer, version} from '../packaging/update.js';

const url = 'https://github.com/maddixmhn/arx-arena/releases/download/v1.10.0/arena.deb';
const hash = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const asset = {name:'arena.deb',browser_download_url:url,digest:'sha256:'+hash};
const release = {tag_name:'v1.10.0',body:'English notes',assets:[asset]};

test('stable versions compare numerically at the first differing component',()=>{
  assert.ok(newer('v1.10.0','1.9.9'));
  assert.ok(newer('v2.0.0','1.99.99'));
  assert.ok(newer('1.0.10','1.0.9'));
  for (const tag of ['v01.1.1','v1.0','1.0.0-beta','v1.0.1/other']) assert.throws(()=>version(tag));
});
test('no prompt for same, older, draft, or prerelease builds',()=>{
  for (const current of ['1.10.0','1.10.1','2.0.0']) assert.equal(offer(release,current,asset.name),null);
  for (const field of ['draft','prerelease']) assert.equal(offer({...release,[field]:true},'1.0.0',asset.name),null);
});
test('only the exact package at the release origin with a SHA-256 digest qualifies',()=>{
  assert.deepEqual(offer(release,'1.0.0',asset.name),{tag:release.tag_name,notes:release.body,url,digest:hash});
  for (const change of [{digest:null},{digest:'sha256:abc'},{name:'arena.rpm'},{browser_download_url:url+'.exe'}])
    assert.equal(offer({...release,assets:[{...asset,...change}]},'1.0.0',asset.name),null);
});
test('release checksum matches the known vector and rejects a changed byte',()=>{
  assert.equal(checksum(Buffer.from('abc')),offer(release,'1.0.0',asset.name).digest);
  assert.notEqual(checksum(Buffer.from('abd')),hash);
});
test('packaged data calls use Arena while local assets and other hosts stay unchanged',()=>{
  const window = {fetch:(url)=>url};
  runInNewContext(readFileSync('packaging/network.js','utf8'),{window});
  for (const path of ['/api','/api/live?symbol=BTC','/api?q=1'])
    assert.equal(window.fetch(path),'https://arx-arena.vercel.app'+path);
  for (const path of ['/library.json','/apiary','https://example.org/api']) assert.equal(window.fetch(path),path);
});

import {check} from '../packaging/prompt.js';
test('the prompt waits for consent, supports dismissal and recovers after failure', async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json(release));
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  for (const lang of ['en','fa']) {
    const buttons = [{},{}], nodes = {h2:{},p:{},div:{}};
    const dialog = {
      setAttribute(){},querySelector:k=>nodes[k],querySelectorAll:()=>buttons,
      showModal(){this.open=true;},close(){this.open=false;}
    };
    globalThis.document = {documentElement:{lang},createElement:()=>dialog,body:{append(){}}};
    let calls=0;
    async function install(data) {
      assert.deepEqual(data,{url,digest:hash});
      if (++calls===1) throw Error();
    }
    globalThis.window = lang==='en'
      ? {__TAURI__:{core:{invoke:(cmd,data)=>{assert.equal(cmd,'install');return install(data);}}}}
      : {Capacitor:{Plugins:{ArenaUpdate:{install}}}};
    await check('1.10.0',asset.name);
    assert.equal(dialog.open,undefined);
    await check('1.0.0',asset.name);
    assert.equal(dialog.dir,lang==='fa'?'rtl':'ltr');
    assert.equal(nodes.p.textContent,release.body);
    buttons[0].onclick();
    assert.equal(dialog.open,false);
    assert.equal(calls,0);
    dialog.showModal();
    await buttons[1].onclick();
    assert.ok(nodes.div.textContent && dialog.open && !buttons[1].disabled);
    await buttons[1].onclick();
    assert.equal(calls,2);
    assert.equal(dialog.open,false);
  }
});
