import assert from 'node:assert/strict';
import test from 'node:test';
import { known, pack, practice, unpack } from '../web/chart-core.js';
import { structure, filledAt } from '../engine/structure.mjs';

test('a drawing comes back at the same place, also when it reaches into the future', () => {
  const times = [10, 20, 30], points = [{ timestamp: 20, value: 5 }, { dataIndex: 6, value: 7 }];
  assert.deepEqual(unpack(pack(points, times), times), [{ timestamp: 20, value: 5 }, { dataIndex: 6, value: 7 }]);
  assert.deepEqual(unpack(pack(points, times), [...times, 40]), [{ timestamp: 20, value: 5 }, { dataIndex: 6, value: 7 }]);
});
test('a replay shows only what was known at that moment', () => {
  const events = [{ kind: 'gap', time: 10, filled: 30 }, { kind: 'break', time: 20 }, { kind: 'block', time: 40 }, { kind: 'swing', time: 5 }];
  assert.deepEqual(known(events, 25), { lines: [events[1]], zones: [events[0]] });
  assert.deepEqual(known(events, 30), { lines: [events[1]], zones: [] });
});
test('a zone is filled at the first bar that goes through it', () => {
  const b = (time, low, high) => ({ time, open: low, close: high, low, high });
  assert.equal(filledAt([b(1, 1, 2), b(2, 5, 6), b(3, 4, 6), b(4, 1, 6)], { side: 1, at: 1, low: 2, high: 5 }), 4);
  assert.equal(filledAt([b(1, 1, 2), b(2, 5, 6)], { side: 1, at: 1, low: 2, high: 5 }), null);
  assert.equal(typeof structure, 'function');
});
test('practice trades pay their cost and a new side closes the old trade', () => {
  const p = practice(0.001); p.trade(1, 100); p.trade(-1, 110); p.close(110);
  const s = p.state(110);
  assert.deepEqual([s.side, s.count, s.won], [0, 2, 1]);
  assert(Math.abs(s.total - (1.099 * 0.999 - 1)) < 1e-12);
});
