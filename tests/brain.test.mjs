import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.document = { documentElement: {}, createElement: () => ({}) }; globalThis.localStorage = { getItem: () => null };
const { understand, route } = await import('../web/brain.js'); const { check } = await import('../web/robot-core.js');
const pick = ({ do: d, box, symbol, frame, robot }) => JSON.parse(JSON.stringify({ d, box, symbol, frame, robot }));

test('orders are understood in English, Persian and Persian in Latin letters', () => {
  const cases = { 'What should I trade in ten minutes today?': { d: 'today' }, 'امروز چی بزنم؟': { d: 'today' }, 'emrooz chi bezanam': { d: 'today' }, 'key beram to moamele': { d: 'today' }, 'طلا رو پیش‌بینی کن': { d: 'open', box: 'forecast', symbol: 'GC=F' }, 'tala ro pish bini kon': { d: 'open', box: 'forecast', symbol: 'GC=F' }, 'forecast gold weekly': { d: 'open', box: 'forecast', symbol: 'GC=F', frame: '1w' }, 'Show the order book of ether': { d: 'open', box: 'book', symbol: 'ETHUSDT' }, 'قیمت دلار': { d: 'look', symbol: 'IR:USD' }, 'hobab sekke': { d: 'open', box: 'toman', symbol: 'IR:COIN-EMAMI' }, 'chart AMZN 15 min': { d: 'open', box: 'chart', symbol: 'AMZN', frame: '15m' }, 'hello there': { d: 'help' }, 'Something about solutions': { d: 'help' } };
  for (const [t, want] of Object.entries(cases)) assert.deepEqual(pick(understand(t)), want, t);
});
test('Persian in Latin letters is answered in Persian', () => { for (const [q, fa] of [['key beram to moamele', true], ['hobab sekke', true], ['قیمت طلا', true], ['forecast gold', false], ['What should I trade today?', false]]) assert.equal(understand(q).fa, fa, q); });

test('robots are made from a sentence', () => {
  assert.deepEqual(understand('Tell me when bitcoin is below 45,000').robot, { kind: 'price', symbol: 'BTCUSDT', level: 45000, above: false }); assert.deepEqual(understand('وقتی دلار رفت بالای ۳۰۰۰۰۰۰ خبرم کن').robot, { kind: 'price', symbol: 'IR:USD', level: 3000000, above: true });
  assert.deepEqual(understand('vaghti btc raft zire 45000 khabaram kon').robot, { kind: 'price', symbol: 'BTCUSDT', level: 45000, above: false }); assert.deepEqual(understand('alert me on news with "Fed"').robot, { kind: 'news', word: 'Fed' });
});
test('a price robot rings once each time the level is passed', async () => {
  let p = 50; const m = {}, r = { kind: 'price', symbol: 'X', level: 45, above: false }, tool = async () => ({ market: { name: 'X' }, bars: [], moving: { close: p } }), ring = async () => !!(await check(r, tool, m)).ring;
  assert.equal(await ring(), false); p = 44; assert.equal(await ring(), true); assert.equal(await ring(), false); p = 46; await ring(); p = 40; assert.equal(await ring(), true);
});
test('a model that does not answer is passed over, and tried again later', async () => {
  const asked = [], l = [{ url: 'a', model: 'one' }, { url: 'b', model: 'two' }], ask = async (m) => { asked.push(m.model); if (m.model === 'one') throw new Error('429'); return 'hi'; }, go = () => route(l, [], {}, () => {}, ask);
  assert.deepEqual(await go(), { text: 'hi', by: 'two' }); await go(); assert.deepEqual(asked, ['one', 'two', 'two']);
  await assert.rejects(route([{ url: 'c', model: 'x' }], [], {}, () => {}, async () => { throw new Error('gone'); }), /gone/);
});
