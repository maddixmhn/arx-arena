import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { FEATURED, GROUPS, alerts, direction, forChart, inGroup, money, quote, route, signed, spark } from '../web/home-core.js';
import { MARKETS } from '../engine/data.mjs';

const bar = (time, close) => ({ time, open: close, high: close, low: close, close, volume: 1 });

test('the price now counts the bar that is still moving, and its change is against the last closed bar', () => {
  const a = quote({ bars: [bar(1, 100), bar(2, 110)], moving: bar(3, 121) }), b = quote({ bars: [bar(1, 100), bar(2, 90)] });
  assert.deepEqual([a.price, a.time, a.change.toFixed(9)], [121, 3, '0.100000000']);
  assert.deepEqual([b.price, b.time, b.change.toFixed(9)], [90, 2, '-0.100000000']);
  assert.equal(quote({ bars: [bar(1, 100)] }), null);
  assert.equal(quote(), null);
});
test('a change always carries its sign in words, so colour is never the only hint', () => {
  assert.equal(signed(0.01234), '+1.23%');
  assert.equal(signed(-0.5), '−50.00%');
  assert.equal(signed(0), '0.00%');
  assert.equal(signed(null), '—');
  assert.deepEqual([0.1, -0.1, 0, null].map(direction), ['rise', 'fall', 'flat', 'flat']);
});
test('prices keep the decimals that matter', () => {
  assert.equal(money(104523.7), '104,524');
  assert.equal(money(1.08234), '1.082');
  assert.equal(money(0.000123456), '0.00012');
  assert.equal(money(NaN), '—');
});
test('the small line of 30 days touches the top at the highest close and the bottom at the lowest', () => {
  assert.equal(spark([1, 3, 2], 100, 20), 'M0.0 20.0L50.0 0.0L100.0 10.0');
  assert.equal(spark([5, 5], 10, 10), 'M0.0 10.0L10.0 10.0');
  assert.equal(spark([1]), '');
});
test('the chart gets every bar, the moving one last, with the names the chart library wants', () => {
  assert.deepEqual(forChart({ bars: [bar(1, 2)], moving: bar(2, 3) }).map((b) => [b.timestamp, b.close]), [[1, 2], [2, 3]]);
});
test('every featured market and every group exists among the markets the server knows', () => {
  for (const s of FEATURED) assert.ok(MARKETS.some((m) => m.symbol === s), s);
  for (const [g] of GROUPS) assert.ok(inGroup(MARKETS, g).length > 0, g);
  assert.equal(GROUPS.reduce((n, [g]) => n + inGroup(MARKETS, g).length, 0), MARKETS.length, 'no market is left out of the board');
});
test('the search box opens a listed market by its symbol or its name', () => {
  assert.equal(route('btcusdt', MARKETS), '/desk#BTCUSDT/1d');
  assert.equal(route('Gold', MARKETS), '/desk#GC%3DF/1d');
  assert.equal(route('something else', MARKETS), null);
  assert.equal(route('  ', MARKETS), null);
});
test('fair-play alerts read the /api/intel answer: items with a publisher name', () => {
  const list = alerts({ alerts: 2, items: [{ source: 'rekt', from: 'rekt.news', kind: 'hack', title: 'Bridge drained', link: 'https://rekt.news/x', time: 1767225600000 }] });
  assert.equal(list.length, 1);
  assert.equal(list[0].source, 'rekt.news');
  assert.equal(list[0].link, 'https://rekt.news/x');
  assert.equal(list[0].time, 1767225600000);
});

test('fair-play alerts show only a title, a source, a safe link and a time', () => {
  const list = alerts({ alerts: [{ why: 'Volume jumped 9 times with no news', source: 'ARX', time: '2027-01-01T00:00:00Z', link: 'javascript:alert(1)' }, { kind: '', title: '' }, { title: 'Exchange hacked', url: 'https://example.org/a' }] });
  assert.deepEqual(list, [{ title: 'Volume jumped 9 times with no news', source: 'ARX', link: null, time: Date.parse('2027-01-01T00:00:00Z') }, { title: 'Exchange hacked', source: '', link: 'https://example.org/a', time: null }]);
  assert.deepEqual(alerts(null), []);
});
test('the home page loads only our own files, no other site', () => {
  const html = readFileSync('web/index.html', 'utf8');
  for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) assert.ok(m[1].startsWith('/'), m[1]);
  for (const id of ['tape-row', 'chart', 'board', 'fair-list', 'live', 'news', 'calendar', 'host', 'search', 'q', 'theme', 'frames', 'featured', 'groups']) assert.ok(html.includes(`id="${id}"`), id);
});
