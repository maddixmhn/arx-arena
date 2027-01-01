import { screen, screenInput } from './screen.mjs';
// What ARX Arena can answer. The web API and the MCP servers both serve this one list.
import fs from 'node:fs';
import { candles, FRAMES, MARKETS, Refused } from '../engine/data.mjs';
import { game, QUESTIONS, score } from '../engine/arena.mjs';
import { decide } from '../engine/decide.mjs';
import { forecast, touch } from '../engine/forecast.mjs';
import { strategies } from '../engine/strategies.mjs';
import { filledAt, profile, RULES, structure, worth } from '../engine/structure.mjs';
import { foretell, sayings, trial } from '../engine/seer.mjs';
import { windows } from '../engine/session.mjs';
import * as sources from './sources.mjs';
import { today } from './today.mjs';
import { check as fairPlay } from './fair.mjs';
import { intel } from './intel.mjs';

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
  screen: { about: 'Check every listed market against all selected rules on closed daily bars.', input: screenInput, run: input => screen(input) },
  filings: { about: 'Latest SEC filings for a US ticker or CIK.', input: { symbol: { type: 'string' } }, need: ['symbol'], run: ({ symbol }) => sources.filings(symbol) },
  today: { about: 'THE TEN-MINUTE TRADE. What to do at this moment: when to come, which market, long or short, entry, stop and when to close, by the break of the first five minutes of New York. "grade" says how far the past supports it: proven, promising or weak. Use this when someone asks what to trade today, now or for a few minutes.', input: {}, run: () => today() },
  arena: {
    about: 'The game against the market. A team of learners says before each bar whether it closes higher (direction) or moves more than usual (size). Answers with the next forecast, the share right over the last 10, 25, 50, 100 and all bars beside the usual answer, each player, and the rival brain. This is a replay in which every answer uses only earlier bars.',
    input: { symbol, frame: { ...frame, description: 'Time frame of one bar. Default 1h.' }, question: { type: 'string', enum: Object.keys(QUESTIONS), description: 'direction or size. Default direction.' }, bars: { type: 'number', description: 'How many past bars to play, 500 to 8000. Default 5000.' } }, need: ['symbol'],
    async run({ symbol: s, frame: f = '1h', question = 'direction', bars }) {
      if (!Object.hasOwn(QUESTIONS, question)) throw new Refused('question must be direction or size');
      const n = number(bars, 5000, 500, 8000, 'bars'), c = await candles(s, f, { count: n }), b = c.bars.slice(-n); if (b.length < 300) throw new Refused('This market needs at least 300 bars of history');
      const g = game(b, question), m = g.moves, step = Math.max(1, Math.floor(m.length / 160)), ms = b.at(-1).time - b.at(-2).time, line = [];
      for (let i = 100; i <= m.length; i += step) line.push([m[i - 1].time, m.slice(i - 100, i).reduce((a, x) => a + x.right, 0) / 100]);
      return { market: c.market, frame: f, question, ask: QUESTIONS[question], price: b.at(-1).close, now: c.moving?.close ?? b.at(-1).close, from: b.at(-1).time, opens: c.moving?.time ?? null, length: ms, white: g.white, black: g.black, ...score(m), line, board: m.slice(-64).map((x) => ({ t: x.time, p: x.p, y: x.y, r: x.right })), next: { ...g.next, players: g.next.players.map((p, k) => ({ ...p, right: score(m.map((x) => ({ right: x.players[k], base: 0, p: 0.5 }))).windows.map((w) => w.right) })) } };
    },
  },
  seer: {
    about: 'The coming year of a market, told as chances: thousands of possible futures built from its real past. For a week, a month, a quarter, half a year and a year it gives the chance of a rise and the range, the chance of falls and rises on the way, and how often such ranges were right in every past year that could be tested. It never gives one single price.',
    input: { symbol }, need: ['symbol'],
    async run({ symbol: s }) {
      const { market, bars } = await candles(s, '1d', { count: 30000 }); if (bars.length < 400) throw new Refused('The Seer needs at least 400 days of history');
      const c = bars.map((b) => b.close), y = market.source === 'binance' ? 365 : market.source === 'iran' ? 300 : 252, every = Math.max(Math.round(y / 4), Math.ceil(c.length / 90));
      return { market, from: bars.at(-1).time, since: bars[0].time, days: c.length, ...foretell(c, y, { paths: 1500 }), tested: Object.fromEntries(['month', 'year'].map((k) => [k, trial(c, y, k, { every, paths: 250 })])) };
    },
  },
  sayings: {
    about: 'Old sayings of Wall Street against 100 years of US shares, and against the last 30 years: which hold, and which are only words.', input: {},
    async run() { const { bars } = await candles('^GSPC', '1d', { count: 30000 }), late = sayings(bars.slice(-7760)); return { since: bars[0].time, sayings: sayings(bars).map((x, i) => ({ ...x, lately: late[i].verdict })) }; },
  },
  hours: {
    about: 'The times of day when a market moves most in the next minutes, in minutes after midnight UTC, against its usual move and against the cost of a trade.', input: { symbol, minutes: { type: 'number', description: 'Length of the trade, 5 to 120. Default 10.' } }, need: ['symbol'],
    async run({ symbol: s, minutes }) { const n = number(minutes, 10, 5, 120, 'minutes'), c = await candles(s, '5m', { count: 9000 }); return { market: c.market, minutes: n, ...windows(c.bars, n, c.market.cost) }; },
  },
  markets: { about: 'Markets, time frames and strategies ARX Arena knows.', input: {}, run: () => ({ markets: MARKETS, frames, strategies: strategies.map(({ id, name, kind }) => ({ id, name, kind })) }) },
  candles: {
    about: 'Prices of one market, oldest first, with the bar that is still moving apart. From one second to one year per bar.', input: { symbol, frame, count: { type: 'number', description: 'Bars wanted, 1 to 5000. Default 500.' } }, need: ['symbol'],
    async run({ symbol: s, frame: f = '1d', count }) { const n = number(count, 500, 1, 5000, 'count'), c = await candles(s, f, { count: n }); return { ...c, bars: c.bars.slice(-n) }; },
  },
  signal: {
    about: 'Long, short or no trade for one market now. Tests every strategy on the whole past of the market with costs, and answers with a trade only when a signal is proven: strategy, entry, stop, target, size, the share of past trades that won and its 95% range.',
    input: { symbol, frame, account: { type: 'number', description: 'Account size, for the position size. Default 10000.' }, risk: { type: 'number', description: 'Percent of the account lost if the stop is hit, 0.01 to 10. Default 1.' } }, need: ['symbol'],
    run: async (q) => ({ ...(await signal(q)), note: NOTE }),
  },
  forecast: {
    about: 'Where the price may be after 1, 5 and 20 bars: a range that held the wanted share (90% by default) of past outcomes, with the share that really fell inside, and the chance of a rise with how often such calls were right. If "useful" is false the direction is no better than a guess: say so.',
    input: { symbol, frame, share: { type: 'number', description: 'Percent of outcomes the range should hold, 50 to 98. Default 90.' }, level: { type: 'number', description: 'A price. Gives the chance to touch it.' } }, need: ['symbol'],
    async run({ symbol: s, frame: f = '1d', share, level }) {
      const q = number(share, 90, 50, 98, 'share') / 100, l = number(level, null, 1e-12, 1e15, 'level'), c = await candles(s, f, { count: 4000 }), r = forecast(c.bars.slice(-8000), { share: q });
      if (r.ok && l) r.level = { price: l, chance: r.steps.map((x) => ({ bars: x.bars, touch: touch(r.price, l, x.range?.volatility ?? 0.01, x.bars) })) };
      return { market: c.market, frame: f, ...r, note: NOTE };
    },
  },
  structure: {
    about: 'Market structure by exact rules, as ICT traders use it: breaks and turns of structure, sweeps of highs and lows, fair value gaps, order blocks, premium or discount, and volume by price. "worth" tells for each kind how often price went its way 10 bars later against any other bar: if "better" is false it is a map, not a signal: say so.',
    input: { symbol, frame }, need: ['symbol'],
    async run({ symbol: s, frame: f = '1d' }) {
      const c = await candles(s, f, { count: 4000 }), bars = c.bars.slice(-8000), r = structure(bars), from = bars.at(-1500)?.time ?? 0, price = (c.moving || bars.at(-1)).close;
      const span = r.high && r.low && r.high.price > r.low.price ? (price - r.low.price) / (r.high.price - r.low.price) : null;
      const events = r.events.filter((e) => e.time >= from && e.kind !== 'swing').map(({ at, from: i, ...e }) => ({ ...e, start: bars[i].time, ...(e.low != null && { filled: filledAt(bars, { ...e, at }) }) }));
      return { market: c.market, frame: f, price, trend: ['down', 'not clear', 'up'][r.trend + 1], place: span == null || span < 0 || span > 1 ? null : { share: span, name: span > 0.5 ? 'premium' : 'discount' }, high: r.high?.price ?? null, low: r.low?.price ?? null, events, worth: worth(bars, r.events), tested: bars.length, rules: RULES, volume: profile(bars.slice(-300)), note: NOTE };
    },
  },
  fair: {
    about: 'FAIR PLAY. Signs that large traders are bending one market against small ones, now: whale walls, spoofing and layering, hidden large orders, wash trading, pump and dump, stop runs and liquidation hunts, and crowded funding and open interest. Each finding has a confidence, a plain reason, a way to protect yourself and its limits. These are warnings, not proof: always give the confidence and the limits.',
    input: { symbol, frame: { ...frame, description: 'Bars for pumps and stop runs. Default 5m.' }, snapshots: { type: 'number', description: 'Snapshots of the book, 1.5 seconds apart, 1 to 8. Default 4.' } }, need: ['symbol'],
    run: async (q) => ({ ...(await fairPlay(q)), note: 'Warnings with a confidence, not proof and not financial advice. Public data does not show who placed an order.' }),
  },
  intel: {
    about: 'Hacks, exploits, rug pulls, scams, manipulation cases, enforcement by the SEC, CFTC and BaFin, and exchange incidents, newest first, with items about the watched coins first. Each item links to its publisher.',
    input: { watch: { type: 'string', description: 'Coins or names with commas between, such as BTC,ETH,uniswap. Default BTC,ETH,SOL,XRP,BNB.' }, days: { type: 'number', description: 'How many days back, 1 to 90. Default 30.' }, kind: { type: 'string', enum: ['hack', 'scam', 'manipulation', 'enforcement', 'warning', 'status'] } },
    run: (q) => intel(q),
  },
  news: { about: 'Headlines now, newest first.', input: { topic: { type: 'string', enum: ['markets', 'crypto', 'economy', 'iran'] } }, run: ({ topic }) => sources.news(topic) },
  calendar: { about: 'Economic events of this week with impact, forecast and previous value.', input: {}, run: () => sources.calendar() },
  options: { about: 'Crypto options: expected volatility by expiry and strike, put/call ratio, max pain. BTC or ETH.', input: { asset: { type: 'string', enum: ['BTC', 'ETH'] } }, run: ({ asset }) => sources.options(asset) },
  funding: { about: 'Funding rates of crypto perpetual futures. Above zero, buyers pay sellers.', input: {}, run: () => sources.funding() },
  book: { about: 'Order book of a crypto coin against USDT, 20 levels.', input: { asset: { type: 'string', description: 'Coin, such as BTC' } }, run: ({ asset }) => sources.book(asset) },
  mood: { about: 'Crypto fear and greed index for 30 days, total value of crypto and the share of Bitcoin.', input: {}, run: () => sources.mood() },
  rates: { about: 'US Treasury yield curve now and a month ago.', input: {}, run: () => sources.rates() },
  economy: { about: 'Yearly inflation, growth, unemployment or public debt of countries since 2000, World Bank.', input: { what: { type: 'string', enum: ['inflation', 'growth', 'unemployment', 'debt'] }, countries: { type: 'string', description: 'Two-letter codes with ; between, such as IR;US;DE' } }, run: ({ what, countries }) => sources.economy(what, countries) },
  positions: { about: 'Net futures positions of funds and hedgers by week for two years, CFTC.', input: { what: { type: 'string', enum: ['gold', 'silver', 'oil', 'euro', 'yen', 'sp500', 'bitcoin'] } }, run: ({ what }) => sources.positions(what) },
  find: { about: 'Finds the symbol of a company, fund, currency or index by name.', input: { text: { type: 'string' } }, need: ['text'], run: ({ text }) => sources.find(text) },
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

/** Seconds an answer of each tool stays fresh. */
export const KEEP = { screen: 60, filings: 300, seer: 3600, sayings: 86400, arena: 5, today: 3, hours: 3600, markets: 3600, history: 86400, scan: 300, signal: 60, candles: 5, forecast: 60, news: 300, calendar: 1800, options: 60, funding: 60, book: 2, mood: 1800, rates: 3600, economy: 86400, positions: 21600, find: 86400, fair: 10, intel: 300 };
/** Seconds this answer stays fresh: one second for one-second bars. */
export const hold = (name, input = {}) => (input.frame === '1s' ? 1 : KEEP[name] ?? 0);

export async function call(name, input = {}) {
  if (!Object.hasOwn(tools, name)) throw new Refused(`Unknown tool. There are: ${Object.keys(tools).join(', ')}`);
  const f = input.frame;
  if (f != null && !frames.includes(f)) throw new Refused(`frame must be one of ${frames.join(', ')}`);
  return tidy(await tools[name].run(input));
}
