import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../services/http.mjs';
import { study } from '../engine/live.mjs';
import { compare, facts, journal, status, testTrend } from '../web/live-core.js';
import { completion, endpoint, reserve, discover, chain } from '../web/router.js';

const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
const provider={url:'https://example.invalid/v1',model:'small',large:'large'};
const reply=content=>Response.json({choices:[{message:{content}}]});
test('URL boundaries, UTC rollover and a shared daily cap across model sizes',()=>{
  for(const url of ['http://example.invalid','file:///tmp','https://example.invalid/?query','https://user@example.invalid']) assert.throws(()=>endpoint(url));
  const m={...provider,price:.2,limit:1},store=storage();
  assert.equal(reserve(m,store,'today').cost,.2);
  assert.throws(()=>reserve({...m,model:m.large},store,'today'));
  assert.equal(reserve(m,store,'tomorrow').calls,1);
});
test('discovery probes only local model lists and ignores dead or empty servers',async()=>{
  const seen=[];
  const results=await discover(async(url,opt)=>{
    seen.push(url);
    assert.equal(opt.redirect,'error');
    if(url.includes('1234')) throw Error();
    return Response.json({data:url.includes('8080')?[]:[{id:'local'}]});
  });
  assert.deepEqual(seen.map(x=>new URL(x).port),['11434','1234','8080']);
  assert.deepEqual(results.map(x=>x.model),['local']);
});
test('a reflected credential or network error cannot reach the answer, progress or console',async t=>{
  globalThis.localStorage=storage();
  const marker=crypto.randomUUID(),log=[];
  for(const name of ['log','warn','error','info','debug']) t.mock.method(console,name,(...args)=>log.push(...args));
  const list=['a','b','c'].map(model=>({...provider,model,key:marker}));
  const seen=[];
  const result=await chain(list,[],null,msg=>log.push(msg),async m=>{
    seen.push(m.model);
    return (await completion(m,[],undefined,async()=>{
      if(m.model==='a')throw Error(marker);
      return reply(m.model==='b'?marker:'accepted');
    })).content;
  });
  assert.deepEqual(seen,['a','b','c']);
  assert.equal(result.text,'accepted');
  assert.equal(JSON.stringify([result,log]).includes(marker),false);
  assert.equal(JSON.parse(localStorage.getItem('arx.calls.'+provider.url)).calls,3);
});
test('Anthropic separates system text and uses Messages',async()=>{
  globalThis.localStorage=storage();
  let sent;
  const r=await completion({...provider,kind:'Anthropic'},[{role:'system',content:'rule'},{role:'user',content:'go'}],undefined,async(url,o)=>{
    sent={url,body:JSON.parse(o.body)};
    return Response.json({content:[{type:'text',text:'ok'}]});
  });
  assert.equal(sent.url,provider.url+'/messages');
  assert.equal(sent.body.system,'rule');
  assert.equal(sent.body.messages.length,1);
  assert.equal(r.content,'ok');
});
test('undo restores each prior state including dismissed crew, chart and notes',()=>{
  const start={symbol:'BTC',period:'5m',line:null,note:'',away:[]},j=journal(start);
  for(const patch of [{symbol:'SOL'},{period:'1h'},{line:90},{note:'test'},{away:[2]}]) j.act(Object.keys(patch)[0],patch);
  j.undo(); assert.deepEqual(j.state.away,[]); assert.equal(j.state.note,'test');
  assert.equal(j.history.length,4);
  for(let i=0;i<5;i++) j.undo();
  assert.deepEqual(j.state,start);
});
test('engine-only speech in both languages gives no source without a feed',()=>{
  for(const t of [(a,b)=>a,(a,b)=>b]){
    for(let i=0;i<5;i++)assert.doesNotMatch(facts(i,null,null,t),/Reuters|Binance|OpenAI|Bloomberg|بایننس|رویترز/);
    assert.equal(facts(1,null,null,t),t('I have no headline.','خبری در دست ندارم.'));
    assert.match(facts(1,null,{source:'Feed',title:'Title'},t),/Feed · Title/);
  }
});
test('aligned comparisons, flat forecasts and hourly stale boundary',()=>{
  const a=[1,2,4,4,3].map((close,time)=>({time,close}));
  assert.deepEqual(testTrend(a),{hits:1,total:2});
  assert.deepEqual(compare(a,a.slice(1,4)),[1,1,1,3]);
  assert.equal(compare(a,a.slice(-1)),null);
  assert.match(status(1,3600001,false,false,3600000),/Last close/);
  assert.match(status(1,3630001,false,false,3600000),/No new/);
});
test('live rejects unknown feeds and sends the selected market and frame upstream',async t=>{
  const get=q=>handle(new Request('http://localhost/api/live?'+q));
  for(const q of ['symbol=INVALID','frame=1s'])assert.equal((await get(q)).status,400);
  const now=Math.floor(Date.now()/900000)*900000,seen=[];
  t.mock.method(globalThis,'fetch',async url=>{
    seen.push(String(url));
    return Response.json(Array.from({length:48},(_,i)=>[now+(i-48)*900000,100,102,99,101,1]));
  });
  const result=await (await get('symbol=ETHUSDT&frame=15m')).json();
  assert.match(seen[0],/ETHUSDT/);assert.match(seen[0],/15m/);
  assert.deepEqual(result.reading,study(result.bars));
});

test('model selection is constrained to known facts and uses the large model for review',async t=>{
  globalThis.localStorage=storage();
  const {consult}=await import('../web/crew.js');
  const models=[];
  t.mock.method(globalThis,'fetch',async(_,options)=>{
    models.push(JSON.parse(options.body).model);
    return reply(models.length===1?'invented output':'1');
  });
  const calls=[];
  const sdk={choose:async(name,prompt,invoke)=>{calls.push(name);return invoke(prompt);}};
  const r=await consult([provider,{...provider,url:'https://second.invalid'}],'Doubter',['fact','countercase'],true,sdk);
  assert.deepEqual(models,['large','large']);
  assert.deepEqual(calls,['Doubter','Doubter']);
  assert.deepEqual(r,{text:'countercase',by:'large'});
  const small=await consult([provider],'Reader',['first','second'],false);
  assert.equal(small.by,'small');
});
