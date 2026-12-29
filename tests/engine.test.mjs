import assert from 'node:assert/strict';
import test from 'node:test';
import { decide } from '../engine/decide.mjs';
import { play, prove, summary, wilson } from '../engine/evidence.mjs';
import { atr, bollinger, ema, rsi, sma } from '../engine/indicators.mjs';
import { strategies } from '../engine/strategies.mjs';

/** Repeatable random numbers. */
export function dice(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function walk(n, seed, drift = () => 0) {
  const rnd = dice(seed), bars = []; let p = 100;
  for (let i = 0; i < n; i++) {
    const open = p; let high = p, low = p;
    for (let k = 0; k < 8; k++) { p *= 1 + (rnd() - 0.5) * 0.008 + drift(i) / 8; high = Math.max(high, p); low = Math.min(low, p); }
    bars.push({ time: i * 86400000, open, high, low, close: p, volume: 1 });
  }
  return bars;
}

test('indicators match values worked out by hand', () => {
  assert.deepEqual(sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  assert.deepEqual(ema([1, 2, 3, 6], 3), [null, null, 2, 4]);
  // gains 0.5, 0.75, 0.375 and losses 0.5, 0.25, 0.625: 100 * 0.375 / 1
  assert.equal(rsi([1, 2, 1, 2, 1], 2).at(-1).toFixed(2), '37.50');
  const b = bollinger([1, 3], 2, 2);
  assert.deepEqual([b.lower[1], b.mid[1], b.upper[1]], [0, 2, 4]);
  assert.deepEqual(atr([{ high: 3, low: 1, close: 2 }, { high: 6, low: 5, close: 5 }], 2), [null, 3]);
});

test('no strategy reads the future', () => {
  const bars = walk(900, 7);
  for (const s of strategies) {
    const full = s.run(bars);
    assert.ok(full.some((x) => x), `${s.id} never acts`);
    for (const cut of [350, 611, 899]) assert.deepEqual(s.run(bars.slice(0, cut)), full.slice(0, cut), `${s.id} at ${cut}`);
  }
});

test('a trade enters at the next open and the stop counts first', () => {
  const flat = { open: 100, high: 100.5, low: 99.5, close: 100 }, bars = Array.from({ length: 5 }, (_, i) => ({ time: i, ...flat }));
  const ones = bars.map(() => 1), sig = [1, 0, 0, 0, 0], plan = { stop: 1, target: 2, bars: 3 };
  bars[2] = { time: 2, open: 100, high: 103, low: 98, close: 100 };
  assert.deepEqual(play(bars, sig, 1, { cost: 0, plan, atr: ones }), [{ in: 1, out: 2, r: -1 }]);
  bars[2].low = 99.5;
  assert.equal(play(bars, sig, 1, { cost: 0, plan, atr: ones })[0].r, 2);
  assert.equal(play(bars, sig, 1, { cost: 0.001, plan, atr: ones })[0].r.toFixed(3), '1.900');
  bars[2] = { time: 2, open: 95, high: 96, low: 94, close: 95 };
  assert.equal(play(bars, sig, 1, { cost: 0, plan, atr: ones })[0].r, -5, 'a gap through the stop costs more than 1 R');
  assert.deepEqual(play(bars.slice(0, 2), sig, 1, { cost: 0, plan, atr: ones }), [], 'an open trade is not a result');
});

test('luck is not accepted as proof', () => {
  let proven = 0;
  for (let seed = 1; seed <= 25; seed++) proven += decide(walk(1500, seed), { cost: 0 }).ideas.filter((i) => i.proven).length;
  assert.ok(proven <= 2, `${proven} of 500 ideas passed on random prices`);
});

test('a real edge is found, and losing it in the newest part is noticed', () => {
  const good = Array.from({ length: 100 }, (_, i) => ({ r: i % 5 < 3 ? 1 : -1 }));
  assert.equal(prove(good.map((t) => ({ r: t.r + 0.2 })), 20).proven, true);
  const faded = [...good.slice(0, 70).map(() => ({ r: 1 })), ...good.slice(70).map(() => ({ r: -0.5 }))];
  assert.deepEqual(prove(faded, 20).reasons, ['lost money in the newest 30% of its trades']);
  assert.deepEqual(prove(good.slice(0, 5), 20).proven, false);
  assert.deepEqual(prove(good.map((t) => ({ r: t.r + 0.2 })), 20, 0.5).reasons, ['no better than entering at any time']);
});

test('summary and interval', () => {
  const s = summary([{ r: 2 }, { r: -1 }, { r: -1 }, { r: 2 }]);
  assert.equal(s.totalR, 2); assert.equal(s.worstFallR, 2); assert.equal(s.winRate, 0.5);
  const [lo, hi] = wilson(50, 100); assert.equal(lo.toFixed(3), '0.404'); assert.equal(hi.toFixed(3), '0.596');
});

test('a decision always says why, and never trades on short history', () => {
  assert.match(decide(walk(100, 1)).why, /300 needed/);
  const d = decide(walk(1200, 3)); assert.ok(d.why); assert.equal(d.ideas.length, strategies.length * 2);
});
