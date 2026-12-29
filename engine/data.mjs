// Prices from public sources, in one shape: { time (ms, UTC), open, high, low, close, volume }, oldest first.
const DAY = 86400000;
export const FRAMES = {
  '1s': { ms: 1000, binance: '1s' }, '1m': { ms: 60000, binance: '1m', yahoo: ['1m', 7] }, '5m': { ms: 300000, binance: '5m', yahoo: ['5m', 59] },
  '15m': { ms: 900000, binance: '15m', yahoo: ['15m', 59] }, '1h': { ms: 3600000, binance: '1h', yahoo: ['1h', 729] }, '4h': { ms: 14400000, binance: '4h' },
  '1d': { ms: DAY, binance: '1d', yahoo: ['1d', 40000], iran: true }, '1w': { ms: 7 * DAY, binance: '1w', yahoo: ['1wk', 40000] },
  '1mo': { ms: 30 * DAY, binance: '1M', yahoo: ['1mo', 40000] }, '1y': { ms: 365 * DAY, from: '1mo' },
};

/** Round-trip cost as a share of the price: fees and spread, on the careful side. */
export const MARKETS = [
  { symbol: 'BTCUSDT', name: 'Bitcoin', group: 'Crypto', source: 'binance', cost: 0.002 },
  { symbol: 'ETHUSDT', name: 'Ether', group: 'Crypto', source: 'binance', cost: 0.002 },
  { symbol: 'SOLUSDT', name: 'Solana', group: 'Crypto', source: 'binance', cost: 0.002 },
  { symbol: 'BNBUSDT', name: 'BNB', group: 'Crypto', source: 'binance', cost: 0.002 },
  { symbol: 'XRPUSDT', name: 'XRP', group: 'Crypto', source: 'binance', cost: 0.002 },
  { symbol: 'GC=F', name: 'Gold', group: 'Metals', source: 'yahoo', cost: 0.0004 },
  { symbol: 'SI=F', name: 'Silver', group: 'Metals', source: 'yahoo', cost: 0.0008 },
  { symbol: 'CL=F', name: 'Oil, WTI', group: 'Energy', source: 'yahoo', cost: 0.0006 },
  { symbol: 'EURUSD=X', name: 'EUR/USD', group: 'Currencies', source: 'yahoo', cost: 0.0002 },
  { symbol: 'GBPUSD=X', name: 'GBP/USD', group: 'Currencies', source: 'yahoo', cost: 0.0002 },
  { symbol: 'JPY=X', name: 'USD/JPY', group: 'Currencies', source: 'yahoo', cost: 0.0002 },
  { symbol: '^GSPC', name: 'S&P 500', group: 'Indices', source: 'yahoo', cost: 0.0003 },
  { symbol: '^IXIC', name: 'Nasdaq', group: 'Indices', source: 'yahoo', cost: 0.0003 },
  { symbol: '^GDAXI', name: 'DAX', group: 'Indices', source: 'yahoo', cost: 0.0003 },
  { symbol: 'AAPL', name: 'Apple', group: 'Shares', source: 'yahoo', cost: 0.0005 },
  { symbol: 'NVDA', name: 'Nvidia', group: 'Shares', source: 'yahoo', cost: 0.0005 },
  { symbol: 'TSLA', name: 'Tesla', group: 'Shares', source: 'yahoo', cost: 0.0005 },
  // Tehran free market, in rial, one bar a day since November 2023
  ...[['USD', 'Dollar in Tehran', 0.005], ['TETHER', 'Tether in Tehran', 0.004], ['GOLD-18K', 'Gold 18K, 1 gram', 0.01], ['GOLD-MISKAL', 'Gold, 1 mesghal', 0.01], ['COIN-EMAMI', 'Emami coin', 0.01], ['COIN-BAHARAZADI', 'Bahar Azadi coin', 0.01], ['COIN-GERAMI', 'Gerami coin', 0.02], ['AED', 'Dirham in Tehran', 0.005], ['TRY', 'Lira in Tehran', 0.01]]
    .map(([s, name, cost]) => ({ symbol: `IR:${s}`, name, group: 'Iran', source: 'iran', unit: 'rial', cost })),
];

export class Refused extends Error {}

/** A listed market, or any other crypto pair or Yahoo symbol with a careful cost. */
export function market(symbol) {
  const s = String(symbol || '').trim().toUpperCase();
  if (!/^[A-Z0-9^.=:-]{1,20}$/.test(s)) throw new Refused('Unknown symbol');
  const known = MARKETS.find((m) => m.symbol === s); if (known) return known;
  if (s.includes(':')) throw new Refused('Unknown symbol');
  return { symbol: s, name: s, group: 'Other', source: /(USDT|USDC|BTC)$/.test(s) && s.length > 5 ? 'binance' : 'yahoo', cost: 0.002 };
}

async function json(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(25000) });
  if (r.status === 400 || r.status === 404) throw new Refused('The source does not know this symbol');
  if (!r.ok) throw new Error(`The price source answered ${r.status}`);
  return r.json();
}

async function binance(symbol, interval, count) {
  let out = [], end = '';
  while (out.length < count) {
    const rows = await json(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${Math.min(1000, count - out.length)}${end}`);
    out = [...rows, ...out];
    if (rows.length < Math.min(1000, count)) break;
    end = `&endTime=${rows[0][0] - 1}`;
  }
  return out.map((k) => ({ time: k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
}

async function yahoo(symbol, [interval, days], now) {
  const end = Math.floor(now / 1000) + 86400, start = Math.max(end - days * 86400, -2208988800);
  const d = await json(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${start}&period2=${end}&interval=${interval}`);
  const c = d.chart?.result?.[0], q = c?.indicators.quote[0];
  if (!c?.timestamp) throw new Refused('No prices for this symbol and time frame');
  return c.timestamp.map((t, i) => ({ time: t * 1000, open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i], volume: q.volume?.[i] || 0 }));
}

async function iran(symbol) {
  const d = await json(`https://api.priceto.day/v1/history/irr/${symbol.slice(3).toLowerCase()}?from=2010-01-01`);
  // The source gives no opening price: each day starts where the one before ended
  return (d.result || []).map((r, i, l) => ({ time: Date.parse(r.time), open: l[i - 1]?.price ?? r.price, high: r.high, low: r.low, close: r.price, volume: 0 }));
}

/** Drops bars that cannot be true: missing or negative prices, a high below the low. Old index data has zero opens. */
export function clean(bars) {
  const out = [];
  for (const b of bars) {
    const open = b.open > 0 ? b.open : out.at(-1)?.close;
    if (!(open > 0 && b.high > 0 && b.low > 0 && b.close > 0) || b.high < b.low || (out.length && b.time <= out.at(-1).time)) continue;
    out.push({ ...b, open, high: Math.max(b.high, open, b.close), low: Math.min(b.low, open, b.close) });
  }
  return out;
}

export function yearly(bars) {
  const out = [];
  for (const b of bars) {
    const y = Date.UTC(new Date(b.time).getUTCFullYear(), 0, 1), l = out.at(-1);
    if (l?.time === y) { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.volume += b.volume; } else out.push({ ...b, time: y });
  }
  return out;
}

/** The source gives currencies a daily close from the start of the day, which makes the next day look easy to foresee.
 *  A currency trades without a pause, so the true close is the open of the next bar. The newest bar has none yet. */
export function trueClose(bars) {
  return bars.map((b, i) => { const close = bars[i + 1]?.open; return close ? { ...b, close, high: Math.max(b.high, close), low: Math.min(b.low, close) } : b; });
}

/** Finished bars, and the bar that is still moving apart from them: signals use finished bars only. */
export async function candles(symbol, frame = '1d', { count = 3000, now = Date.now() } = {}) {
  const m = market(symbol), f = FRAMES[frame];
  if (!f) throw new Refused(`Time frame must be one of ${Object.keys(FRAMES).join(', ')}`);
  if (f.from) { const c = await candles(symbol, f.from, { count, now }); const y = yearly([...c.bars, ...(c.moving ? [c.moving] : [])]); return { market: m, frame, bars: y.slice(0, -1), moving: y.at(-1) }; }
  if (!f[m.source]) throw new Refused(`${m.name} has no ${frame} prices here`);
  const currency = m.source === 'yahoo' && frame === '1d' && m.symbol.endsWith('=X');
  let all = clean(m.source === 'iran' ? await iran(m.symbol) : m.source === 'binance' ? await binance(m.symbol, f.binance, count) : (await yahoo(m.symbol, f.yahoo, now)));
  const next = frame === '1mo' && all.length ? Date.UTC(new Date(all.at(-1).time).getUTCFullYear(), new Date(all.at(-1).time).getUTCMonth() + 1, 1) : (all.at(-1)?.time ?? 0) + f.ms;
  if (currency) all = trueClose(all);
  const moving = next > now || currency ? all.pop() ?? null : null;
  return { market: m, frame, bars: all.slice(-Math.max(count, m.source === 'yahoo' && frame === '1d' ? 30000 : 0)), moving };
}
