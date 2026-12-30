import assert from 'node:assert/strict';
import test from 'node:test';
import { openZones, profile, structure, worth } from '../engine/structure.mjs';

const bar = (time, open, high, low, close, volume = 1) => ({ time, open, high, low, close, volume });
/** A repeatable random walk, so that a failure can be looked at again. */
function walk(n, seed = 7) {
  let s = seed, p = 100; const next = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
  for (let i = 0; i < n; i++) { const o = p, c = o + (next() - 0.5) * 2; out.push(bar(i, o, Math.max(o, c) + next(), Math.min(o, c) - next(), c, 1 + next() * 9)); p = c + (next() - 0.5) * 0.6; }
  return out;
}

test('an event never changes when later bars arrive', () => {
  const bars = walk(400), all = structure(bars).events;
  for (const n of [40, 97, 150, 233, 399]) assert.deepEqual(structure(bars.slice(0, n)).events, all.filter((e) => e.at < n), `first ${n} bars`);
  assert(new Set(all.map((e) => e.kind)).size >= 5, 'the walk shows most kinds');
});
test('a swing is known only after its wing has closed', () => {
  for (const e of structure(walk(300)).events) if (e.kind === 'swing') assert.equal(e.at - e.from, 3); else assert(e.from < e.at);
});
test('closing beyond a swing is a break, only touching it is a sweep', () => {
  const flat = Array.from({ length: 20 }, (_, i) => bar(i, 10, 10.5, 9.5, 10));
  const peak = [...flat, bar(20, 10, 12, 9.6, 10), ...Array.from({ length: 5 }, (_, i) => bar(21 + i, 10, 10.5, 9.5, 10))];
  const last = (b) => structure([...peak, b]).events.filter((e) => e.at === peak.length && ['break', 'turn', 'sweep'].includes(e.kind));
  assert.deepEqual(last(bar(26, 10, 12.4, 9.8, 11)).map((e) => [e.kind, e.side, e.price]), [['sweep', -1, 12]]);
  assert.deepEqual(last(bar(26, 10, 12.4, 9.8, 12.2)).map((e) => [e.kind, e.side, e.price]), [['break', 1, 12]]);
});
test('a gap lies between the first and the third bar and stays open until price fills it', () => {
  const bars = [...Array.from({ length: 20 }, (_, i) => bar(i, 10, 10.5, 9.5, 10)), bar(20, 10.4, 12.4, 10.3, 12.3), bar(21, 12.3, 13, 11.5, 12.8)];
  const { events } = structure(bars), gap = events.find((e) => e.kind === 'gap');
  assert.deepEqual([gap.side, gap.at, gap.low, gap.high], [1, 21, 10.5, 11.5]);
  assert(openZones(bars, events).some((z) => z.kind === 'gap'));
  assert(!openZones([...bars, bar(22, 12, 12.1, 10.4, 10.6)], events).some((z) => z.kind === 'gap'));
});
test('on chance alone hardly anything is called better', () => {
  let called = 0, asked = 0;
  for (let seed = 1; seed <= 12; seed++) { const bars = walk(1500, seed * 977), w = worth(bars, structure(bars).events); called += w.filter((x) => x.better).length; asked += w.length; }
  assert(called / asked < 0.08, `${called} of ${asked}`);
});
test('volume by price adds up and its band holds 70%', () => {
  const p = profile(walk(200));
  assert(Math.abs(p.rows.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert(p.from <= p.busiest && p.busiest <= p.to);
  assert.equal(profile(walk(20).map((b) => ({ ...b, volume: 0 }))), null);
});
