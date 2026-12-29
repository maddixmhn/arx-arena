import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY, judge } from '../web/trader-core.js';
import { follow, keep } from '../scripts/traders-record.mjs';
const run = (months, f) => { let p = 0; const h = [[0, 0]]; for (let i = 1; i <= months; i++) h.push([i * 30 * DAY, (p += f(i))]); return h; };

test('an account is judged by its whole history', () => {
  assert.equal(judge(run(12, () => 100), 10000).verdict, 'real'); assert.equal(judge(run(3, () => 100), 10000).verdict, 'young'); assert.equal(judge(run(12, () => -1), 10000).verdict, 'losing'); assert.equal(judge(run(12, (i) => (i === 5 ? 1000 : 10)), 10000).verdict, 'lucky');
  assert.equal(judge(run(12, () => 100), 1e8).verdict, 'fast', 'earns less than a follower pays'); assert.equal(judge(run(12, (i) => (i <= 6 ? 200 : i <= 10 ? -190 : 60)), 10000).verdict, 'back'); assert.equal(judge([[0, 0]], 1), null);
});
const row = (id, all, month, week) => ({ id, allTime: { pnl: all }, month: { pnl: month, vlm: 1, roi: month / 100 }, week: { pnl: week, vlm: 1, roi: 0 } });
test('winners are chosen by what they earned before, not by the result itself', () => { const k = keep([row('a', 100, 90, 0), row('b', 50, -5, 0), row('c', 1, 1, 0)], 'allTime', 'month', 1); assert.equal(k.top.won, 0); assert.equal(k.all.won, 2 / 3); });
test('a group is written first and marked a week later', () => {
  const rows = [row('a', 100, 10, 1), row('b', 50, 40, 1)], one = follow({ open: [], done: [] }, rows, 1000); assert.equal(one.open.length, 1); assert.equal(follow(one, rows, 2000).open.length, 1);
  const two = follow(one, [row('a', 120, 0, 0), row('b', 40, 0, 0)], 1000 + 7 * DAY); assert.equal(two.done[0].all.won, 0.5); assert.equal(two.open.length, 1);
});
