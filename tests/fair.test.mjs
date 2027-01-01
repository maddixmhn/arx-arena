import assert from 'node:assert/strict';
import test from 'node:test';
import { crowding, icebergs, pump, spoofing, stopRuns, verdict, walls, wash } from '../engine/fair.mjs';
import { book, order, trades } from '../engine/schema.mjs';

/** A calm book around 100: levels 0.01 apart, sizes near 2. */
function calm(time = 0, extra = {}) {
  const bids = [], asks = [];
  for (let i = 0; i < 60; i++) { bids.push([Number((99.99 - i * 0.01).toFixed(2)), 2 + (i % 3) * 0.5]); asks.push([Number((100.01 + i * 0.01).toFixed(2)), 2 + (i % 3) * 0.5]); }
  for (const [side, p, q] of extra.levels || []) { const l = side === 'buy' ? bids : asks, at = l.findIndex((x) => x[0] === p); if (at >= 0) l[at] = [p, q]; }
  return book({ time, bids, asks });
}
/** A random walk of bars with steady volume. */
function bars(n, { seed = 7, vol = 100 } = {}) {
  let s = seed, p = 100; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
  return Array.from({ length: n }, (_, i) => { const o = p; p *= 1 + r() * 0.004; return { time: i * 60000, open: o, high: Math.max(o, p) * 1.001, low: Math.min(o, p) * 0.999, close: p, volume: vol * (1 + r() * 0.2) }; });
}

test('the schema reads books, trades and Databento order events into one shape', () => {
  const b = book({ time: 5, bids: [{ price: '99', size: '1' }, ['100', '2']], asks: [['101', '1'], ['0', '3']] });
  assert.deepEqual(b.bids, [[100, 2], [99, 1]]); assert.deepEqual(b.asks, [[101, 1]]);
  assert.throws(() => book({ time: 1, bids: [[101, 1]], asks: [[100, 1]] }), /crossed/);
  assert.throws(() => book({ bids: [[99, 1]], asks: [[100, 1]] }), /needs its time/);
  assert.deepEqual(trades([{ time: 2, price: 1, amount: 3, side: 'A' }, { time: 1, price: 1, size: 0 }]), [{ time: 2, price: 1, size: 3, side: 'sell', id: null }]);
  assert.deepEqual(order({ time: 1, action: 'C', side: 'B', price: 10, size: 2, order: 77 }), { time: 1, action: 'cancel', side: 'bid', price: 10, size: 2, order: '77' });
  assert.throws(() => order({ action: 'X' }), /Unknown/);
});

test('a whale wall is found, and a calm book has none', () => {
  assert.equal(walls(calm()).found, false);
  const w = walls(calm(0, { levels: [['buy', 99.9, 120]] }));
  assert.equal(w.found, true); assert.equal(w.facts.walls[0].price, 99.9); assert.match(w.why, /buy wall of 120 at 99\.9/);
  assert.ok(w.counter && w.limits);
});

test('orders placed and pulled before any trade reach them are spoofing; layers raise the confidence', () => {
  const tape = [{ time: 0, price: 100.01, size: 0.1, side: 'buy' }];
  const quiet = [0, 1, 2, 3].map((t) => calm(t * 1000));
  assert.equal(spoofing(quiet, tape).found, false);
  const one = [calm(0), calm(1000, { levels: [['buy', 99.95, 60]] }), calm(2000), calm(3000)];
  const a = spoofing(one, tape);
  assert.equal(a.found, true); assert.equal(a.facts.events[0].price, 99.95);
  const stack = [calm(0), calm(1000, { levels: [['buy', 99.95, 60], ['buy', 99.94, 60], ['buy', 99.93, 60]] }), calm(2000), calm(3000)];
  const b = spoofing(stack, tape);
  assert.equal(b.facts.layers, 1); assert.ok(b.confidence > a.confidence);
  // The same order that trades away is not spoofing.
  const traded = spoofing(one, [...tape, { time: 1500, price: 99.95, size: 58, side: 'sell' }]);
  assert.equal(traded.facts.events.length, 0);
  assert.equal(spoofing([calm()], []).facts.enough, false);
  // Trades that start after the snapshots cannot tell a pulled order from a filled one.
  assert.equal(spoofing(one, [{ time: 2500, price: 100, size: 1, side: 'buy' }]).facts.enough, false);
});

test('a price that trades far more than it shows, and stays, hides a large order', () => {
  const books = [calm(0), calm(1000), calm(2000)];
  assert.equal(icebergs(books, [{ time: 500, price: 99.99, size: 1, side: 'sell' }]).found, false);
  const ts = [500, 600, 700, 1500, 1600].map((t) => ({ time: t, price: 99.99, size: 4, side: 'sell' }));
  const f = icebergs(books, ts);
  assert.equal(f.found, true); assert.equal(f.facts.events[0].side, 'buy'); assert.match(f.why, /hidden buyer/);
});

test('wash trading shows as equal trades back to back from both sides and sizes that break Benford', () => {
  let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const honest = Array.from({ length: 600 }, (_, i) => ({ time: i * 700, price: 100, size: Number((10 ** (r() * 3 - 1)).toFixed(4)), side: r() > 0.5 ? 'buy' : 'sell' }));
  assert.equal(wash(honest).found, false);
  const fake = []; for (let i = 0; i < 300; i++) { fake.push({ time: i * 2000, price: 100, size: 5.5, side: 'buy' }, { time: i * 2000 + 10, price: 100, size: 5.5, side: 'sell' }); }
  const w = wash(fake);
  assert.equal(w.found, true); assert.ok(w.facts.pairs >= 250); assert.ok(w.facts.benfordGap > 0.015);
  assert.equal(wash(honest.slice(0, 50)).facts.enough, false);
});

test('a pump on a burst of volume is found, and a dump after it is named', () => {
  assert.equal(pump(bars(200)).found, false);
  const b = bars(200), at = 150;
  for (let i = at; i < at + 5; i++) { const p = b[i - 1].close * 1.04; b[i] = { ...b[i], open: b[i - 1].close, close: p, high: p * 1.002, low: b[i - 1].close * 0.999, volume: 2000 }; }
  for (let i = at + 5; i < 200; i++) { const p = b[i - 1].close * 0.985; b[i] = { ...b[i], open: b[i - 1].close, close: p, high: b[i - 1].close * 1.001, low: p * 0.999, volume: 300 }; }
  const f = pump(b);
  assert.equal(f.found, true); assert.equal(f.facts.events.at(-1).dumped, true); assert.match(f.why, /pump and dump/i);
});

test('a spike through an obvious low that closes back inside is a stop run; falling open interest makes it a hunt', () => {
  assert.equal(stopRuns(bars(120)).found, false);
  const b = bars(120), i = 118, lo = Math.min(...b.slice(i - 20, i).map((x) => x.low));
  b[i] = { ...b[i], open: b[i - 1].close, close: b[i - 1].close * 1.0005, low: lo * 0.996, high: b[i - 1].close * 1.001, volume: 220 };
  const plain = stopRuns(b);
  assert.equal(plain.facts.events.at(-1).side, 'down');
  const oi = b.map((x, k) => ({ time: x.time, value: k === i ? 900 : 1000 })), hunt = stopRuns(b, oi);
  assert.ok(hunt.confidence > plain.confidence); assert.match(hunt.why, /closed by force/);
});

test('extreme funding and open interest that piles up without a move are crowding', () => {
  const calmFunding = Array.from({ length: 40 }, (_, i) => ({ time: i, rate: 0.0001 + (i % 2) * 0.00002 }));
  assert.equal(crowding(calmFunding).found, false);
  const flat = [...Array.from({ length: 99 }, (_, i) => ({ time: i, rate: 0.0001 })), { time: 99, rate: 0.000102 }];
  assert.equal(crowding(flat).found, false, 'a tiny change after flat funding is not crowding');
  const hot = [...calmFunding.slice(0, -1), { time: 39, rate: 0.0012 }], f = crowding(hot);
  assert.equal(f.found, true); assert.equal(f.facts.crowded, 'long');
  const b = bars(40), oi = b.map((x, k) => ({ time: x.time, value: 1000 * (1 + k * 0.01) })), g = crowding([], oi, b);
  assert.equal(g.found, true); assert.match(g.why, /piling up/);
  assert.equal(crowding([], []).facts.enough, false);
});

test('the verdict puts the strongest warning first and says when there is none', () => {
  const none = verdict([walls(calm()), pump(bars(200))]);
  assert.equal(none.level, 'none'); assert.match(none.summary, /No strong sign/);
  const some = verdict([walls(calm()), walls(calm(0, { levels: [['sell', 100.05, 200]] }))]);
  assert.equal(some.findings[0].found, true); assert.match(some.summary, /1 warning/); assert.match(some.note, /not proof/);
});

test('the page shows each finding in English or Persian, and no advice when nothing is found', async () => {
  const { WORDS, card } = await import('../web/fair-core.js');
  const f = walls(calm(0, { levels: [['buy', 99.9, 120]] })), c = card(f, WORDS.fa);
  assert.equal(c.level, WORDS.fa[f.level]); assert.equal(c.width, Math.round(f.confidence * 100)); assert.ok(c.counter);
  assert.equal(card(walls(calm()), WORDS.en).counter, null);
  assert.equal(card(spoofing([calm()], []), WORDS.en).level, 'Not enough data');
  assert.deepEqual(Object.keys(WORDS.en).sort(), Object.keys(WORDS.fa).sort());
});
