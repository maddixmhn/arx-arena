// What TradeLab can answer. The web API and the MCP servers both serve this one list.
import fs from 'node:fs';
import { candles, FRAMES, MARKETS, Refused } from '../engine/data.mjs';
import { decide } from '../engine/decide.mjs';
import { strategies } from '../engine/strategies.mjs';

const century = JSON.parse(fs.readFileSync(new URL('../history/century.json', import.meta.url), 'utf8'));
const frames = Object.keys(FRAMES);
const symbol = { type: 'string', description: 'A market such as BTCUSDT, GC=F (gold), EURUSD=X, ^GSPC or AAPL. See the markets tool.' };
const frame = { type: 'string', enum: frames, description: 'Time frame of one bar. Default 1d.' };
const NOTE = 'Research, not financial advice. Past results do not promise future ones; every trade can lose.';

const number = (v, fallback, min, max, name) => {
  if (v == null || v === '') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Refused(`${name} must be from ${min} to ${max}`);
  return n;
};
const round = (x) => (typeof x === 'number' && !Number.isInteger(x) ? Number(x.toPrecision(7)) : x);
const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)])) : round(v));

async function signal({ symbol: s, frame: f = '1d', account, risk }, count = 4000) {
  const options = { account: number(account, 10000, 1, 1e12, 'account'), riskShare: number(risk, 1, 0.01, 10, 'risk') / 100 };
  const c = await candles(s, f, { count });
  const d = decide(c.bars, { cost: c.market.cost, ...options });
  return { market: c.market, frame: f, from: c.bars[0]?.time, last: c.moving?.close ?? c.bars.at(-1)?.close, ...d };
}

export const tools = {
  markets: { about: 'Markets, time frames and strategies TradeLab knows.', input: {}, run: () => ({ markets: MARKETS, frames, strategies: strategies.map(({ id, name, kind }) => ({ id, name, kind })) }) },
  candles: {
    about: 'Prices of one market, oldest first, with the bar that is still moving apart. From one second to one year per bar.', input: { symbol, frame, count: { type: 'number', description: 'Bars wanted, 1 to 5000. Default 500.' } }, need: ['symbol'],
    async run({ symbol: s, frame: f = '1d', count }) { const n = number(count, 500, 1, 5000, 'count'), c = await candles(s, f, { count: n }); return { ...c, bars: c.bars.slice(-n) }; },
  },
  signal: {
    about: 'Long, short or no trade for one market now. Tests every strategy on the whole past of the market with costs, and answers with a trade only when a signal is proven: strategy, entry, stop, target, size, the share of past trades that won and its 95% range.',
    input: { symbol, frame, account: { type: 'number', description: 'Account size, for the position size. Default 10000.' }, risk: { type: 'number', description: 'Percent of the account lost if the stop is hit, 0.01 to 10. Default 1.' } }, need: ['symbol'],
    run: async (q) => ({ ...(await signal(q)), note: NOTE }),
  },
  scan: {
    about: 'The signal of every listed market on one time frame, markets with a trade first.', input: { frame },
    async run({ frame: f = '1d' }) {
      const rows = await Promise.all(MARKETS.map(async (m) => {
        try { const { ideas, ...d } = await signal({ symbol: m.symbol, frame: f }, 3000); return { ...d, proven: ideas.filter((i) => i.proven).length, signalsNow: ideas.filter((i) => i.age != null).length }; } catch (e) { return { market: m, frame: f, action: 'no data', why: e instanceof Refused ? e.message : 'The price source did not answer' }; }
      }));
      const rank = (r) => (r.action === 'long' || r.action === 'short' ? 0 : r.action === 'no trade' ? 1 : 2);
      return { frame: f, rows: rows.sort((a, b) => rank(a) - rank(b)), note: NOTE };
    },
  },
  history: {
    about: 'A century of markets worked out from public records: US shares by day since 1926 (every year, great falls and recoveries, best and worst days, calendar months, results of holding for 1 day to 20 years), S&P by year since 1871, gold since 1833.',
    input: { part: { type: 'string', enum: Object.keys(century), description: 'One part only. Default: all.' } },
    run({ part }) { if (part && !Object.hasOwn(century, part)) throw new Refused(`part must be one of ${Object.keys(century).join(', ')}`); return part ? { [part]: century[part] } : century; },
  },
};

export async function call(name, input = {}) {
  if (!Object.hasOwn(tools, name)) throw new Refused(`Unknown tool. There are: ${Object.keys(tools).join(', ')}`);
  const f = input.frame;
  if (f != null && !frames.includes(f)) throw new Refused(`frame must be one of ${frames.join(', ')}`);
  return tidy(await tools[name].run(input));
}
