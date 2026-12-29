import assert from 'node:assert/strict';
import test from 'node:test';
import { directionForecast, forecast, rangeForecast, touch } from '../engine/forecast.mjs';
import { walk } from './engine.test.mjs';

test('the 90% range holds about 90% of outcomes, also when volatility jumps', () => {
  const calm = walk(3000, 11);
  for (const h of [1, 5]) { const r = rangeForecast(calm, h); assert.ok(Math.abs(r.inside - 0.9) < 0.025, `${h}: ${r.inside}`); assert.ok(r.low < calm.at(-1).close && r.high > calm.at(-1).close); }
  let p = 100; const jump = calm.map((b, i) => { const k = i > 1500 ? 4 : 1, open = p, g = (x) => open * (x / b.open) ** k; p = g(b.close); return { ...b, open, high: g(b.high), low: g(b.low), close: p }; });
  const r = rangeForecast(jump, 1); assert.ok(Math.abs(r.inside - 0.9) < 0.03, `jump: ${r.inside}`);
  assert.ok(rangeForecast(calm, 1, 0.5).high < rangeForecast(calm, 1, 0.9).high);
});

test('marks use no future bar', () => {
  const bars = walk(900, 4), cut = bars.slice(0, 700), a = rangeForecast(cut, 5), b = rangeForecast(cut.map((x) => ({ ...x })).concat(walk(200, 99).map((x, i) => ({ ...x, time: (700 + i) * 86400000 }))).slice(0, 700), 5);
  assert.deepEqual(a, b);
});

test('direction: random prices are not called useful, a clear pattern is', () => {
  let called = 0; for (let s = 1; s <= 12; s++) called += directionForecast(walk(1200, s), 1).useful; assert.ok(called <= 2, `${called} of 12`);
  let up = false; const seesaw = walk(1500, 2).map((b, i) => { up = i % 2 === 0; const open = up ? 100 : 102, close = up ? 102 : 100; return { ...b, open, close, high: 102.5, low: 99.5 }; });
  const d = directionForecast(seesaw, 1); assert.equal(d.useful, true); assert.ok(d.right > 0.9);
});

test('touching a level', () => { assert.equal(touch(100, 100, 0.01, 5).toFixed(2), '1.00'); assert.ok(touch(100, 110, 0.01, 5) < 0.001); assert.equal(forecast(walk(100, 1)).ok, false); });
