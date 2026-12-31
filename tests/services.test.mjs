import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test, { afterEach } from 'node:test';
import { candles, clean, MARKETS, yearly } from '../engine/data.mjs';
import { handle } from '../services/http.mjs';
import { answer, forget } from '../services/mcp.mjs';
import { readFeed } from '../services/sources.mjs';
import { walk } from './engine.test.mjs';

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; forget(); });
const DAY = 86400000;
/** Stands in for the price sources, with bars that end today. */
function prices(n = 1200) {
  const start = Math.floor(Date.now() / DAY) * DAY - (n - 1) * DAY, bars = walk(n, 5).map((b, i) => ({ ...b, time: start + i * DAY }));
  globalThis.fetch = async (u) => {
    const url = new URL(u);
    if (url.hostname.includes('binance')) {
      const end = Number(url.searchParams.get('endTime') || Infinity);
      return Response.json(bars.filter((b) => b.time <= end).slice(-url.searchParams.get('limit')).map((b) => [b.time, b.open, b.high, b.low, b.close, 1]));
    }
    return Response.json({ chart: { result: [{ timestamp: bars.map((b) => b.time / 1000), indicators: { quote: [Object.fromEntries(['open', 'high', 'low', 'close', 'volume'].map((k) => [k, bars.map((b) => b[k])]))] } }] } });
  };
  return bars;
}
const get = async (path, options) => { const r = await handle(new Request(`http://x/api/${path}`, options)); return { status: r.status, headers: r.headers, body: r.status === 204 || r.status === 202 ? null : await r.json() }; };

test('long crypto history is joined without gaps, and the moving bar is kept apart', async () => {
  const bars = prices(2500), c = await candles('btcusdt', '1d', { count: 2300 });
  assert.equal(c.bars.length, 2299); assert.equal(c.moving.time, bars.at(-1).time);
  assert.ok(c.bars.every((b, i) => !i || b.time - c.bars[i - 1].time === DAY));
});

test('bars that cannot be true are repaired or left out', () => {
  const out = clean([{ time: 1, open: 0, high: 5, low: 4, close: 5 }, { time: 2, open: 5, high: 6, low: 4, close: 5 }, { time: 3, open: 0, high: 7, low: 6, close: 7 }, { time: 4, open: 5, high: null, low: 4, close: 5 }, { time: 3, open: 5, high: 6, low: 4, close: 5 }]);
  assert.deepEqual(out.map((b) => [b.time, b.open, b.low]), [[2, 5, 4], [3, 5, 5]]);
  assert.equal(yearly([{ time: Date.UTC(2020, 1), open: 1, high: 3, low: 1, close: 2, volume: 1 }, { time: Date.UTC(2020, 5), open: 2, high: 9, low: 2, close: 8, volume: 1 }])[0].high, 9);
});

test('the API gives a full signal, and plain errors', async () => {
  prices();
  const s = await get('signal?symbol=AAPL&account=5000&risk=2');
  assert.equal(s.status, 200); assert.ok(['long', 'short', 'no trade'].includes(s.body.action)); assert.equal(s.body.ideas.length, 20); assert.match(s.body.note, /not financial advice/);
  for (const [path, said] of [['signal?symbol=<x>', /Unknown symbol/], ['signal?symbol=AAPL&risk=50', /risk must be/], ['candles?symbol=AAPL&frame=2h', /frame must be/], ['candles?symbol=AAPL&frame=1s', /no 1s prices/], ['history?part=toString', /part must be/]]) {
    const r = await get(path); assert.equal(r.status, 400, path); assert.match(r.body.error, said);
  }
  assert.equal((await get('constructor')).status, 404); assert.equal((await get('signal', { method: 'DELETE' })).status, 405);
  globalThis.fetch = async () => { throw new Error('secret host down'); };
  const down = await get('signal?symbol=AAPL'); assert.equal(down.status, 502); assert.doesNotMatch(down.body.error, /secret/);
});

test('a scan survives one dead source', async () => {
  prices(); const good = globalThis.fetch;
  globalThis.fetch = async (u) => (String(u).includes('BTCUSDT') ? new Response('', { status: 500 }) : good(u));
  const { body } = await get('scan'); assert.equal(body.rows.length, MARKETS.length); assert.equal(body.rows.at(-1).action, 'no data');
});

test('prices of Tehran start each day where the last one ended', async () => {
  globalThis.fetch = async () => Response.json({ result: [{ price: 100, high: 101, low: 99, time: '2026-01-01T00:00:00Z' }, { price: 110, high: 111, low: 105, time: '2026-01-02T00:00:00Z' }] });
  const { bars } = await candles('ir:usd'); assert.deepEqual(bars.map((b) => [b.open, b.low, b.close]), [[100, 99, 100], [100, 100, 110]]);
});

test('news keeps text only and refuses links that are not web addresses', () => {
  const xml = '<rss><item><title><![CDATA[Gold &amp; <b>oil</b>]]></title><link>https://a.b/c</link><pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link></item></rss>';
  assert.deepEqual(readFeed(xml, 'X'), [{ title: 'Gold & oil', link: 'https://a.b/c', time: Date.UTC(2026, 11, 28, 10), source: 'X' }]);
});

test('MCP works over the web and over standard input', async () => {
  const post = (m) => get('mcp', { method: 'POST', body: JSON.stringify(m) });
  const hello = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }); assert.equal(hello.body.result.protocolVersion, '2025-06-18');
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const h = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'history', arguments: { part: 'us_market_daily' } } });
  const data = JSON.parse(h.body.result.content[0].text).us_market_daily; assert.equal(data.from, '1926-07-01'); assert.equal(data.worst_days[0].date, '1987-10-19');
  assert.equal((await answer({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'candles', arguments: { symbol: '!' } } })).result.isError, true);
  assert.equal((await answer({ jsonrpc: '2.0', id: 4, method: 'nope' })).error.code, -32601);
  const p = spawn(process.execPath, ['services/stdio.mjs'], { cwd: new URL('..', import.meta.url) }); let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stdin.end('oops\n{"jsonrpc":"2.0","id":9,"method":"tools/list"}\n'); await new Promise((r) => p.on('close', r));
  const lines = out.trim().split('\n').map((l) => JSON.parse(l)); assert.equal(lines[0].error.code, -32700); assert.equal(lines[1].result.tools.length, 24);
});

test('MCP answers carry structured data, are kept for a while, and failures are logged and not kept', async (t) => {
  prices(); const good = globalThis.fetch; let asked = 0;
  globalThis.fetch = async (u) => { asked += 1; return good(u); };
  const ask = (args, id = 1) => answer({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'candles', arguments: args } });
  const first = (await ask({ symbol: 'AAPL', count: 50 })).result;
  assert.deepEqual(first.structuredContent, JSON.parse(first.content[0].text)); assert.equal(first.structuredContent.bars.length, 50);
  const once = asked; assert.ok(once > 0);
  await ask({ count: 50, symbol: 'AAPL' }, 2); assert.equal(asked, once, 'the same question in another order is answered from memory');
  await ask({ symbol: 'AAPL', count: 60 }, 3); assert.ok(asked > once, 'a different question asks the source');
  forget(); const logged = t.mock.method(console, 'error', () => {});
  globalThis.fetch = async () => { throw new Error('secret host down'); };
  const down = (await ask({ symbol: 'MSFT' }, 4)).result;
  assert.equal(down.isError, true); assert.doesNotMatch(down.content[0].text, /secret/); assert.equal(logged.mock.callCount(), 1); assert.match(logged.mock.calls[0].arguments.join(' '), /candles secret host down/);
  globalThis.fetch = good; assert.equal((await ask({ symbol: 'MSFT' }, 5)).result.isError, undefined, 'a failure is not kept');
  const list = (await answer({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'history', arguments: { part: 'us_market_daily' } } })).result;
  assert.equal(list.structuredContent.us_market_daily.from, '1926-07-01');
});
