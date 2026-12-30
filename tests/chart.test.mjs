import assert from 'node:assert/strict';
import test from 'node:test';
import { known, lineAlert, pack, places, practice, unpack, versus } from '../web/chart-core.js';
import { check } from '../web/robot-core.js';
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

test('a compared market starts at the first bar in view and never knows a later price', () => {
  const mine = [10, 20, 30, 40].map((timestamp, i) => ({ timestamp, close: 100 + i })), other = [{ time: 20, close: 50 }, { time: 35, close: 60 }, { time: 45, close: 99 }];
  const r = versus(mine, other, 0);
  assert.deepEqual(r[0], {}); // the other market did not exist yet
  assert.deepEqual(r[1], { v: 101, change: 0 });
  assert.deepEqual(r[2], { v: 101, change: 0 }); // its bar of 35 is still in the future
  assert.ok(Math.abs(r[3].change - 0.2) < 1e-12 && Math.abs(r[3].v - 121.2) < 1e-9);
  assert.equal(versus(mine, other, 3)[3].v, 103);
  assert.deepEqual(versus(mine, [], 0), [{}, {}, {}, {}]);
});

test('an alert follows a drawn line bar by bar', () => {
  const times = [10, 20, 30, 40, 50], line = (name, points) => lineAlert(name, points, times);
  assert.deepEqual(line('horizontalStraightLine', [{ timestamp: 20, value: 7 }]), { from: 50, value: 7, slope: 0, until: null });
  assert.deepEqual(line('rayLine', [{ timestamp: 10, value: 1 }, { timestamp: 30, value: 3 }]), { from: 50, value: 5, slope: 1, until: null });
  assert.deepEqual(line('segment', [{ timestamp: 10, value: 1 }, { dataIndex: 6, value: 7 }]), { from: 50, value: 5, slope: 1, until: 2 });
  assert.equal(line('segment', [{ timestamp: 10, value: 1 }, { timestamp: 30, value: 3 }]), null); // it ended in the past
  assert.equal(line('rayLine', [{ timestamp: 30, value: 1 }, { timestamp: 10, value: 3 }]), null); // it runs to the left
  assert.equal(line('straightLine', [{ timestamp: 30, value: 1 }, { timestamp: 30, value: 3 }]), null); // upright
  assert.equal(line('simpleAnnotation', [{ timestamp: 30, value: 1 }]), null);
});

test('a line robot rings once when the price crosses, and says when the line is over', async () => {
  const robot = { kind: 'line', symbol: 'X', frame: '1h', from: 50, value: 5, slope: 1, until: 3, over: false }, memory = {};
  const at = (times, close) => check(robot, async () => ({ market: { name: 'X' }, bars: times.map((time) => ({ time, close })), moving: null }), memory);
  assert.ok(!(await at([40, 50], 4)).ring);
  assert.ok(!(await at([40, 50, 60], 5.5)).ring); // the line is at 6 now
  assert.match((await at([40, 50, 60], 6.5)).ring, /crossed above/);
  assert.ok(!(await at([40, 50, 60], 6.6)).ring);
  assert.match((await at([40, 50, 60, 70], 6.6)).ring, /crossed below/); // the line rose to 7
  assert.match((await at([40, 50, 60, 70, 80, 90], 20)).said, /ended/);
  assert.match((await at([60, 70], 20)).said, /too old/);
});

test('layouts fill the width and do not overlap', () => {
  for (const n of [2, 3, 4, 6, 8]) {
    const l = places(n), cells = new Set(); assert.equal(l.length, n);
    for (const [x, y, w, h] of l) { assert.ok(x + w <= 24); for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { assert.ok(!cells.has(`${i},${j}`)); cells.add(`${i},${j}`); } }
    assert.equal(cells.size % 24, 0);
  }
});
