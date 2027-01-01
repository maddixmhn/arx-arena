import { study } from '../engine/live.mjs';
import { candles } from '../engine/data.mjs';
// The web API: GET /api/<tool>?name=value, and MCP at POST /api/mcp.
import { Refused } from '../engine/data.mjs';
import { answer } from './mcp.mjs';
import { call, tools } from './tools.mjs';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, mcp-protocol-version, mcp-session-id' };
const KEEP = { screen: 60, filings: 300, seer: 3600, sayings: 86400, arena: 5, today: 3, hours: 3600, markets: 3600, history: 86400, scan: 300, signal: 60, candles: 5, forecast: 60, news: 300, calendar: 1800, options: 60, funding: 60, book: 2, mood: 1800, rates: 3600, economy: 86400, positions: 21600, find: 86400, fair: 10, intel: 300 };
const send = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...CORS, 'cache-control': 'no-store', ...headers } });

export async function handle(request) {
  const url = new URL(request.url, 'http://localhost'), name = url.pathname.replace(/^\/api(\/index$|\/|$)/, '').replace(/\/$/, '');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (name === 'mcp') {
    if (request.method !== 'POST') return send({ error: 'Send MCP messages with POST' }, 405, { allow: 'POST, OPTIONS' });
    const text = await request.text();
    if (text.length > 100000) return send({ error: 'Message too long' }, 413);
    let m; try { m = JSON.parse(text); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not JSON' } }, 400); }
    const a = await answer(m);
    return a ? send(a) : new Response(null, { status: 202, headers: CORS });
  }
  if (request.method !== 'GET') return send({ error: 'Use GET' }, 405, { allow: 'GET, OPTIONS' });
  if (!name) return send({ name: 'ARX Arena', tools: Object.fromEntries(Object.entries(tools).map(([k, t]) => [k, { about: t.about, input: t.input, need: t.need || [] }])) });
  if (name === 'live') {
    try {
      const symbol = url.searchParams.get('symbol') ?? 'BTCUSDT';
      const frame = url.searchParams.get('frame') ?? '5m';
      if (!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(symbol) || !['5m','15m','1h'].includes(frame))
        return send({ error: 'Unsupported live feed' }, 400);
      const { bars } = await candles(symbol, frame, { count: 300 });
      const reading = study(bars);
      if (reading) return send({ bars: bars.slice(-48), reading });
    } catch { /* Retry on the next poll. */ }
    return send({ error: 'No candle data' }, 503);
  }
  if (!Object.hasOwn(tools, name)) return send({ error: 'Not found' }, 404);
  url.searchParams.delete('tool'); // Vercel adds the name of the route api/[tool] to every request
  const query = Object.fromEntries(url.searchParams), hold = query.frame === '1s' ? 1 : KEEP[name];
  try { return send(await call(name, query), 200, { 'cache-control': `public, max-age=0, s-maxage=${hold}, stale-while-revalidate=${hold * 2}` }); } catch (e) {
    if (e instanceof Refused) return send({ error: e.message }, 400);
    console.error(name, e.message);
    return send({ error: 'The price source did not answer. Try again in a minute.' }, 502);
  }
}
