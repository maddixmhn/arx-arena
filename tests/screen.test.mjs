import test from 'node:test';
import assert from 'node:assert/strict';
import { screen } from '../services/screen.mjs';
import { MARKETS } from '../engine/data.mjs';
import { call, tools } from '../services/tools.mjs';

const bars = Array.from({length:400}, (_,i) => ({time:i*86400000,open:i+1,close:i+1,high:i+1,low:i+1,volume:10}));
bars.at(-1).volume = 20;
const status = async (rules, sample=bars) => (await screen(rules,async () => ({bars:sample}), [{symbol:'X'}])).rows[0].status;

test('daily screen combines strict RSI and EMA rules and inclusive distance, volume and change', async () => {
  assert.equal(await status({rsiAbove:'99',ema50:'above',ema200:'above',nearHigh:0,volume:2,change:0.25}), 'match');
  for (const rule of [{rsiAbove:100},{rsiBelow:100},{ema50:'below'},{ema200:'below'},{volume:2.01},{change:0.26}])
    assert.equal(await status({nearHigh:0,...rule}),'no match');
  assert.equal(await status({rsiBelow:1,ema50:'below',ema200:'below'},bars.map(b=>({...b,close:401-b.close}))), 'match');
  const copy = structuredClone(bars);
  copy[0].high = 900;
  assert.equal(await status({nearHigh:0},copy),'match');
  copy[50].high = 500;
  assert.equal(await status({nearHigh:19},copy),'no match');
  assert.equal(await status({nearHigh:20},copy),'match');
});
test('structure needs a confirmed swing followed by a break', async () => {
  for (const trend of ['up','down']) {
    const sample = [1,2,3,5,4,3,2,6].map(n => {
      const close = trend === 'up' ? n : 10-n;
      return {open:close,high:close,low:close,close};
    });
    assert.equal(await status({trend},sample),'match');
    assert.equal(await status({trend:trend === 'up'?'down':'up'},sample),'no match');
  }
});
test('missing observations override nonmatches and each listed market appears exactly once', async () => {
  for (const rule of [{rsiBelow:50},{ema50:'above'},{ema200:'below'},{nearHigh:3},{volume:1},{trend:'down'},{change:0}])
    assert.equal(await status(rule,bars.slice(-1)),'no answer');
  assert.equal(await status({rsiBelow:30,volume:2},bars.map(b=>({...b,volume:0}))),'no answer');
  const seen = [];
  const {rows} = await screen({change:1},async (symbol,frame) => {
    seen.push([symbol,frame]);
    if (symbol === MARKETS[0].symbol) throw Error();
    return {bars};
  });
  assert.deepEqual(seen,MARKETS.map(m=>[m.symbol,'1d']));
  assert.equal(rows[0].status,'no answer');
  assert.ok(rows.slice(1).every(r=>r.status==='no match'));
});
test('screen refuses bad rules before contacting sources', async () => {
  for (const rule of [{foo:1},{trend:'sideways'},{volume:-1},{nearHigh:101},{change:true},{rsiAbove:' '},{ema50:50}])
    await assert.rejects(screen(rule,()=>assert.fail()),/rule/);
});
test('SEC ticker lookup, fixed agent, safe links, CIK refusal and missing company', async t => {
  assert.equal(Object.keys(tools).length,26);
  const urls = [];
  t.mock.method(globalThis,'fetch',async (url,opts) => {
    urls.push(url);
    assert.equal(opts.headers['User-Agent'],'ARX-Arena');
    if (url.endsWith('0043.json')) return new Response('',{status:403});
    return Response.json({filings:{recent:{accessionNumber:['0000000042-26-000001'],form:['8-K'],filingDate:['2026-01-02']}}});
  });
  const {rows} = await call('filings',{symbol:'42'});
  assert.equal(urls[0],'https://data.sec.gov/submissions/CIK0000000042.json');
  assert.deepEqual(rows,[{form:'8-K',date:'2026-01-02',link:'https://www.sec.gov/Archives/edgar/data/42/000000004226000001/0000000042-26-000001-index.html'}]);
  await assert.rejects(call('filings',{symbol:'43'}),/SEC refused/);
  await assert.rejects(call('filings',{symbol:'ABC'}),/Enter its CIK/);
  await assert.rejects(call('filings',{symbol:'../'}),/ticker/);
  await assert.rejects(call('filings',{symbol:'constructor'}),/ticker|CIK/);
  await call('filings',{symbol:'brk.b'});
  assert.equal(urls[2],'https://data.sec.gov/submissions/CIK0001067983.json');
  assert.equal(urls.length,3);
});

test('the route name that Vercel adds is not a rule', async t => {
  const { handle } = await import('../services/http.mjs');
  t.mock.method(globalThis, 'fetch', async () => { throw Error('offline'); });
  const answer = await handle(new Request('http://x/api/screen?ema200=above&tool=screen')), body = await answer.json();
  assert.equal(answer.status, 200, JSON.stringify(body));
  assert.ok(body.rows.length > 20 && body.rows.every(r => r.status === 'no answer'));
  assert.equal((await handle(new Request('http://x/api/screen?wrong=1&tool=screen'))).status, 400);
});
