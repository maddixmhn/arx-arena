import assert from 'node:assert/strict';
import test from 'node:test';
import { follow, nextOpen, openingDay, openings, wait, windows } from '../engine/session.mjs';
import { phase } from '../services/today.mjs';

const MIN = 60000, open = Date.UTC(2026, 11, 29, 14, 30), bar = (k, o, h, l, c) => ({ time: open + k * 5 * MIN, open: o, high: h, low: l, close: c, volume: 1 });
const first = bar(0, 100, 101, 99, 100.5), up = bar(1, 100.5, 102, 100, 101.8), hold = bar(2, 101.8, 103.5, 101.5, 103);

test('New York opens at 14:30 UTC in winter and 13:30 in summer, not at weekends', () => {
  assert.equal(nextOpen(Date.UTC(2026, 11, 29, 2)), open); assert.equal(nextOpen(Date.UTC(2026, 6, 6, 2)), Date.UTC(2026, 6, 6, 13, 30));
  assert.equal(nextOpen(Date.UTC(2026, 11, 25, 22)), Date.UTC(2026, 11, 28, 14, 30)); assert.equal(nextOpen(open + 39 * MIN), open); assert.equal(nextOpen(open + 41 * MIN), open + 1440 * MIN);
});

test('one opening day is counted as a trader would live it', () => {
  const t = openingDay([first, up, hold], 0); assert.deepEqual([t.side, t.entry, t.stop, t.exit, t.r], ['long', 101, 99, 103, 1]);
  assert.equal(openingDay([first, bar(1, 100, 102, 98, 101), hold], 0).r, -1, 'both sides touched is a loss');
  assert.equal(openingDay([first, up, bar(2, 98, 98.5, 97, 98)], 0).r, -1.5, 'a gap through the stop costs more');
  const s = openingDay([first, bar(1, 100, 100.8, 98, 98.5), bar(2, 98.5, 99, 97, 97)], 0); assert.deepEqual([s.side, s.r], ['short', 1]);
  assert.equal(openingDay([first, ...[1, 2, 3, 4, 5, 6].map((k) => bar(k, 100, 100.9, 99.1, 100))], 0).side, null);
  assert.equal(openingDay([first, up], 0).open, true); assert.equal(openings([bar(-1, 1, 2, 1, 2), first, up, hold], 0).length, 1);
});

test('the steps of the day follow each other and never look ahead', () => {
  const at = (m, bars) => phase(bars, open, open + m * MIN, 0);
  assert.equal(at(-60, []).step, 'before'); assert.equal(at(2, [first]).step, 'range'); assert.equal(at(8, []).step, 'closed');
  assert.deepEqual((({ step, high, low }) => [step, high, low])(at(6, [first, bar(1, 100, 100.9, 100, 100.5)])), ['armed', 101, 99]);
  const t = at(8, [first, up]); assert.deepEqual([t.step, t.side, t.entry, t.stop, t.closeAt], ['trade', 'long', 101, 99, open + 15 * MIN]); assert.equal(t.r.toFixed(2), '0.40');
  assert.equal(at(12, [first]).step, 'late', 'an old price never says go'); assert.equal(at(12, [first, up, bar(2, 101, 101.2, 98.9, 99)]).why, 'The stop was hit'); assert.equal(at(15, [first, up, hold]).step, 'done'); assert.equal(at(36, [first, ...[1, 2, 3, 4, 5, 6, 7].map((k) => bar(k, 100, 100.9, 99.1, 100))]).step, 'none');
});

test('an open trade is held or closed', () => {
  const t = { side: 'short', entry: 100, stop: 102, target: 96, closeAt: 1000 };
  assert.equal(follow(t, 99, 500).action, 'hold'); assert.equal(follow(t, 99, 500).r, 0.5); assert.match(follow(t, 102, 500).why, /stop/); assert.match(follow(t, 96, 500).why, /target/); assert.match(follow(t, 99, 1000).why, /time/);
});

test('busy times are found, and midnight is no obstacle', () => {
  const bars = []; for (let d = 0; d < 40; d++) for (let k = 0; k < 288; k++) bars.push({ time: (d * 288 + k) * 300000, open: 100, high: k === 174 ? 101 : 100.2, low: k === 175 ? 99 : 100, close: 100, volume: 1 });
  const w = windows(bars, 10, 0.001); assert.equal(w.best[0].at, 870); assert.ok(w.best[0].times > 4); assert.equal(wait(10, 10, 1430 * MIN), 20); assert.equal(wait(1435, 10, 1439 * MIN), 0);
});
