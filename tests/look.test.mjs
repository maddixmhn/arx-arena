import assert from 'node:assert/strict';
import test from 'node:test';
import { understand } from '../web/brain.js';
import { clean, DEFAULTS, DESIGNS, on, said, vars } from '../web/look-core.js';
test('every ready design is allowed as it is', () => { for (const [n, d] of Object.entries(DESIGNS)) { const l = clean(d); for (const k in d) assert.equal(l[k], d[k], `${n}.${k}`); assert.ok(vars(l, true)['--rise']); } });
test('a foreign file cannot bring CSS, unknown settings or bad values', () => { const l = clean({ css: '* { background: url(https://x) }', corner: 900, accent: 'red;}', theme: 'x', evil: 1, gap: 9, __proto__: { size: 1 } }, { foreign: true }); assert.deepEqual(l, { ...DEFAULTS, gap: 9 }); });
test('candles are green and red unless the user says otherwise', () => { assert.deepEqual([vars(DEFAULTS, true)['--rise'], vars(DEFAULTS, true)['--fall']], ['#1fb584', '#ef5063']); assert.equal(vars({ ...DEFAULTS, candles: 'own', rise: '#123456' }, true)['--rise'], '#123456'); assert.equal(vars(DEFAULTS, true)['--up'], undefined); });
test('text on a coloured button can be read', () => { assert.equal(on('#ffe600'), '#0a0a0a'); assert.equal(on('#101080'), '#ffffff'); });
test('the agent understands a design in both languages', () => { assert.equal(understand('glass theme').design, 'Glass'); assert.equal(understand('تم شیشه‌ای').design, 'Glass'); assert.equal(understand('tanzimat baz kon').do, 'design'); assert.equal(said('terminal'), 'Terminal'); assert.notEqual(understand('forecast gold').do, 'design'); });
