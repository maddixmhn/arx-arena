import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { foretell, futures, sayings, trial } from '../engine/seer.mjs';
import { mark, open } from '../scripts/seer-record.mjs';
let s = 11; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, bell = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283185 * rnd()), closes = [100]; for (let i = 0; i < 5000; i++) closes.push(closes.at(-1) * Math.exp(0.0002 + 0.01 * bell()));

test('the same past gives the same answer, and chances are in order', () => { const a = foretell(closes, 252, { paths: 300 }), b = foretell(closes, 252, { paths: 300 }); assert.deepEqual(a, b); for (const x of Object.values(a.spans)) assert.deepEqual(x.levels.map((l) => l[1]), [...x.levels.map((l) => l[1])].sort((p, q) => p - q)); assert.ok(a.spans.year.levels.at(-1)[1] > a.spans.week.levels.at(-1)[1]); });
test('on an honest random market the year stays inside about as often as promised', () => { const t = trial(closes, 252, 'year', { every: 63, paths: 300 }); assert.ok(t.count > 50 && t.in90 > 0.75, `${t.in90} of ${t.count}`); });
test('nothing later than the day itself is used', () => { const a = futures(closes.slice(0, 2000), 252, { paths: 50 }), b = futures([...closes.slice(0, 2000)], 252, { paths: 50 }); assert.deepEqual([...a.falls], [...b.falls]); });
test('a saying is only believed with proof', () => { const bars = closes.map((c, i) => ({ time: i * 864e5, close: c })); assert.ok(sayings(bars).filter((x) => x.verdict.includes('holds')).length <= 1); });
test('a seal is opened when its day has come, and never changed', () => { const f = foretell(closes, 252, { paths: 200 }), seal = [{ symbol: 'X', from: 0, price: f.price, spans: f.spans }], D = 864e5; open(seal, 'X', [{ time: 6 * D, close: 1 }]); assert.equal(seal[0].truth, undefined); open(seal, 'X', [{ time: 8 * D, close: f.price }]); open(seal, 'X', [{ time: 8 * D, close: 5 }]); assert.equal(seal[0].truth.week, f.price); assert.equal(mark(seal).week.in90, 1); assert.equal(mark(seal).year.count, 0); });
test('the robot on Cloudflare remembers what it has said', async () => {
  const src = fs.readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8').replace("import robots from '../robots.json';", 'const robots = [];').replace("'../web/robot-core.js'", `'${new URL('../web/robot-core.js', import.meta.url)}'`), { turn } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
  const kv = {}, env = { MEMORY: { get: async (k) => kv[k], put: async (k, v) => { kv[k] = v; } } }, said = [], r = [{ name: 'p', kind: 'price', symbol: 'X', level: 45, above: false }], ask = async () => ({ market: { name: 'X' }, bars: [], moving: { close: 40 } }), go = (t) => turn(env, t, r, ask, async (x) => said.push(x)); await go(1e6); await go(1e6 + 1000); await go(2e6); assert.equal(said.length, 1);
});
