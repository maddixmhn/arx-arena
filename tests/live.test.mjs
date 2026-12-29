import test from 'node:test';
import assert from 'node:assert/strict';
import { study } from '../engine/live.mjs';
import { split, status, strokes } from '../web/live-core.js';
import { handle } from '../services/http.mjs';

const bars = Array.from({length:48},(_,i)=>{
  const close = 100 + i%5;
  return {time:i*300000, open:close, high:close+1, low:close-1, close};
});
test('pen draws trend, levels, confirmed swing and zone in order',()=>{
  const {lines} = study(bars);
  const all = ['trend','support','resistance','swing','zone'];
  for (let i=0;i<5;i++) {
    const visible = strokes(lines,i*1800+625,false);
    assert.deepEqual(visible.map(x=>x.id),all.slice(0,i+1));
    assert.equal(visible.at(-1).progress,.5);
  }
  assert.deepEqual(strokes(lines,0,true),all.map(id=>({id,progress:1})));
  assert.deepEqual(lines.swing.map(p=>p.value),[105,99]);
  assert.deepEqual(lines.zone.map(p=>p.value),[104,106]);
});
test('a break uses the old resistance until the next candle',()=>{
  const next = [...bars,{...bars[0],time:48*300000,high:120,close:118}];
  const r = study(next);
  assert.equal(r.broken,'resistance');
  assert.equal(r.lines.resistance[0].value,105);
  assert.equal(r.invalid,99);
  assert.equal(r.daily,118/100-1);
  assert.equal(study([...next,{...bars[1],time:49*300000}]).lines.resistance[0].value,120);
  assert.equal(study(bars.slice(0,10)),null);
});
test('split counts higher and lower closes and excludes ties',()=>{
  assert.deepEqual(split([1,0,-1,1]),{up:2,down:1,share:2/3});
  assert.equal(split([0]).share,.5);
  assert.equal(split([-1]).share,0);
  assert.equal(study(bars).votes.length,24);
});
test('a frozen feed and a failed poll report the last real close in both languages',()=>{
  const time = Date.UTC(2026,0,1,1,5);
  assert.match(status(time,time+329999,false,false),/Last close/);
  assert.match(status(time,time+330000,false,false),/No new data since .*2026-01-01 01:05 UTC/);
  assert.match(status(time,time,true,true),/بدون دادهٔ تازه از .*01:05 UTC/);
  assert.match(status(null,time,true,false),/Retrying/);
});
test('live route excludes moving candle and returns no invented bars on outage',async t=>{
  const now = Math.floor(Date.now()/300000)*300000;
  const rows = bars.map((b,i)=>[now+(i-47)*300000,b.open,b.high,b.low,b.close,1]);
  t.mock.method(globalThis,'fetch',async()=>Response.json(rows));
  const get = ()=>handle(new Request('http://localhost/api/live'));
  const data = await (await get()).json();
  assert.equal(data.bars.at(-1).time,now-300000);
  assert.deepEqual(data.reading,study(data.bars));
  rows.length=0;
  assert.equal((await get()).status,503);
});
