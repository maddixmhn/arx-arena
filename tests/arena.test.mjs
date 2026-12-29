import assert from 'node:assert/strict';
import test from 'node:test';
import { game, score, WARM } from '../engine/arena.mjs';
import { trueClose } from '../engine/data.mjs';
import { advance } from '../scripts/arena-record.mjs';

function series(n, next, seed = 7) { let s = seed, c = 100, last = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = []; for (let i = 0; i < n; i++) { const r = next(rnd, last, i), o = c; c *= Math.exp(r); last = r; out.push({ time: i * 36e5, open: o, high: Math.max(o, c) * 1.001, low: Math.min(o, c) * 0.999, close: c, volume: 100 + rnd() * 50 }); } return out; }
const noise = series(3000, (r) => (r() - 0.5) * 0.02), habit = series(3000, (r, l) => (l > 0 ? -1 : 1) * (r() < 0.75 ? 1 : -1) * (0.002 + r() * 0.01));

test('on pure chance white finds nothing', () => { for (const q of ['direction', 'size']) { const a = score(game(noise, q).moves).windows.at(-1); assert.ok(Math.abs(a.right - 0.5) < 0.035, `${q} ${a.right}`); } });
test('a real habit of the market is learned', () => { const g = game(habit); assert.ok(score(g.moves).windows.at(-1).right > 0.68); });
test('no answer depends on a later bar', () => {
  const full = game(habit).moves, cut = game(habit.slice(0, 1500)); assert.deepEqual(full.slice(0, cut.moves.length), cut.moves); assert.equal(full[cut.moves.length].p, cut.next.p);
  const changed = habit.map((b, i) => (i < 1500 ? b : { ...b, close: b.close * 2, high: b.high * 2 })); assert.deepEqual(game(changed).moves.slice(0, 1500 - WARM - 1), cut.moves);
});
test('scores are counted over 10, 25, 50, 100 and all', () => { const m = Array.from({ length: 200 }, (_, i) => ({ right: +(i >= 190), base: 1, p: 0.6 })); assert.deepEqual(score(m).windows.map((w) => [w.last, w.right]), [[10, 1], [25, 0.4], [50, 0.2], [100, 0.1], ['all', 0.05]]); });
test('a forecast is written once, early, and settled by the bar after it', () => {
  const b = habit.slice(0, 700), H = 36e5, t = b.at(-1).time, s = { symbol: 'X', frame: '1h', late: H / 2, bars: b, moving: { time: t + H } };
  assert.equal(advance([], s, t + H + H * 0.6).open.length, 0, 'too late in the bar'); const a = advance([], s, t + H + 1000); assert.equal(a.open.length, 4); assert.equal(advance(a.open, s, t + H + 2000).open.length, 4, 'not twice');
  const n = advance(a.open, { ...s, bars: habit.slice(0, 701), moving: { time: t + 2 * H } }, t + 2 * H + 1000); assert.equal(n.done.length, 4); assert.equal(n.open.length, 4); const d = n.done.find((x) => x.q === 'direction'); assert.equal(d.y, +(habit[700].close > habit[699].close)); assert.ok(d.made < d.done);
});
test('a currency closes where the next bar opens', () => { const l = trueClose([{ time: 1, open: 1, high: 1.1, low: 0.9, close: 1 }, { time: 2, open: 1.2, high: 1.3, low: 1.1, close: 1.2 }]); assert.deepEqual([l[0].close, l[0].high, l[1].close], [1.2, 1.2, 1.2]); });
