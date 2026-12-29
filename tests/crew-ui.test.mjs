import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { study } from '../engine/live.mjs';

// Exercise the real event handlers with a minimal DOM. No layout or canvas assertions.
const nodes=new Map();
class Element {
  children=[];style={setProperty(){}};dataset={};textContent='';classList={toggle(){}};
  set id(id){nodes.set(id,this);}
  get firstChild(){return this.children[0];}
  setAttribute(k,v){this[k]=String(v);}
  append(...kids){this.children.push(...kids);}
  appendChild(k){this.append(k);return k;}
  prepend(k){this.children.unshift(k);}
  replaceChildren(...kids){this.children=kids;}
  contains(){return false;}
  click(){if(!this.disabled)return this.onclick();}
  showModal(){this.open=true;}
  close(){this.open=false;this.onclose?.();}
}
const get=id=>nodes.get(id);
const bars=Array.from({length:48},(_,i)=>({time:Date.now()+(i-48)*300000,open:100,high:106,low:99,close:100+i%5}));
const chart={setTimezone(){},setPriceVolumePrecision(){},resize(){},setOffsetRightDistance(){},setBarSpace(){},
  scrollToRealTime(){},clearData(){},applyNewData(){},convertToPixel:points=>points.map((_,x)=>({x,y:1}))};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const create=()=>new Element();
globalThis.document={documentElement:{},body:create(),createElement:create,createElementNS:create,getElementById:get,querySelector:()=>get('title')};
globalThis.localStorage={getItem:k=>localStorage[k]||null,setItem:(k,v)=>{localStorage[k]=v;}};
globalThis.window={klinecharts:{init:()=>chart}};
globalThis.matchMedia=()=>({matches:true});
globalThis.ResizeObserver=class{observe(){}};
globalThis.requestAnimationFrame=fn=>fn();
globalThis.cancelAnimationFrame=()=>{};
globalThis.fetch=async path=>Response.json(path.startsWith('/api/news')?{items:[{source:'Test',title:'News'}]}:
  path.includes('/models')?{data:[]}:{bars,reading:study(bars)});
for(const lang of ['en','fa'])test('live crew controls and undo in '+lang,async t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  nodes.clear();
  for(const [,id] of readFileSync('web/live.html','utf8').matchAll(/id="(.*?)"/g)) nodes.set(id,create());
  nodes.set('title',create());get('track').clientWidth=390;
  globalThis.location={search:'?lang='+lang};
  await import('../web/live.js?test='+lang);
  await settle();
  assert.equal(document.documentElement.dir,lang==='fa'?'rtl':'ltr');
  assert.equal(get('tools').hidden,false);
  const call=i=>get('crew').children[i].click();
  const press=i=>get('actions').children[i].click();
  const undo=()=>get('undo').click();
  assert.equal(get('crew').children.length,5);
  assert.match(get('voice').textContent,/Engine only|فقط موتور/);
  press(1); await settle(); assert.match(get('title').textContent,/ETH/);
  press(4); await settle(); assert.match(get('frame').textContent,/15|۱۵/);
  press(6);assert.ok(get('ink').children.some(x=>x['stroke-dasharray']==='2 4'));
  undo();assert.ok(!get('ink').children.some(x=>x['stroke-dasharray']==='2 4'));
  call(1);await press(0);assert.match(get('voice').textContent,/Test · News/);
  undo();assert.doesNotMatch(get('voice').textContent,/Test · News/);
  call(2);press(0);assert.match(get('result').textContent,/UTC/);
  await press(1);assert.match(get('result').textContent,/BTC/);
  call(3);get('actions').firstChild.valueAsNumber=2;press(1);assert.match(get('result').textContent,/USDT/);
  call(4);get('actions').firstChild.value='Memo';press(1);assert.match(get('result').textContent,/Memo/);
  undo();assert.doesNotMatch(get('result').textContent,/Memo/);
  get('away').click();assert.equal(get('crew').children[4].firstChild.style.visibility,'hidden');
  call(4);assert.equal(get('crew').children[4].firstChild.style.visibility,'');
  get('settings').click();assert.equal(get('router').open,true);
  get('router').close();
});
