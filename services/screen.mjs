import { candles, MARKETS, Refused } from '../engine/data.mjs';
import { ema, rsi, sma } from '../engine/indicators.mjs';
import { structure } from '../engine/structure.mjs';

export const screenInput = {
  rsiAbove: { type: 'number', minimum: 0, maximum: 100 },
  rsiBelow: { type: 'number', minimum: 0, maximum: 100 },
  ema50: { type: 'string', enum: ['above', 'below'] },
  ema200: { type: 'string', enum: ['above', 'below'] },
  nearHigh: { type: 'number', minimum: 0, maximum: 100, description: 'At most this percent below the 52-week high' },
  volume: { type: 'number', minimum: 0, description: 'At least this multiple of the previous 20 sessions’ mean volume' },
  change: { type: 'number', description: 'Minimum daily change in percent' },
  trend: { type: 'string', enum: ['up', 'down'] },
};

function matches(bars, rules) {
  const last = bars.at(-1), prices = bars.map(b => b.close);
  if (!last || !prices.every(p => Number.isFinite(p) && p > 0)) return null;
  const checks = [];
  for (const [key, value] of rules) {
    let x, pass;
    if (key.startsWith('rsi')) {
      x = rsi(prices).at(-1);
      pass = key === 'rsiAbove' ? x > value : x < value;
    } else if (key.startsWith('ema')) {
      x = ema(prices, Number(key.slice(3))).at(-1);
      pass = value === 'above' ? last.close > x : last.close < x;
    } else if (key === 'nearHigh') {
      const start = last.time - 364 * 86400000;
      if (!(bars[0].time <= start)) return null;
      x = Math.max(...bars.filter(b => b.time > start).map(b => b.high));
      pass = last.close >= x * (1 - value / 100);
    } else if (key === 'volume') {
      const volumes = bars.slice(-21).map(b => b.volume);
      if (volumes.length < 21 || !volumes.every(v => Number.isFinite(v) && v >= 0)) return null;
      const mean = sma(volumes, 20).at(-2);
      if (!mean) return null;
      x = last.volume / mean;
      pass = x >= value;
    } else if (key === 'change') {
      x = 100 * (last.close - prices.at(-2)) / prices.at(-2);
      pass = x >= value;
    } else {
      if (bars.length < 8) return null;
      x = structure(bars).trend;
      pass = x === (value === 'up' ? 1 : -1);
    }
    if (!Number.isFinite(x)) return null;
    checks.push(pass);
  }
  return checks.every(Boolean);
}

export async function screen(input, read = candles, markets = MARKETS) {
  const rules = Object.entries(input).map(([key, raw]) => {
    if (!Object.hasOwn(screenInput, key)) throw new Refused('Unknown screen rule');
    const spec = screenInput[key];
    if (spec.enum?.includes(raw)) return [key, raw];
    const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
    if (spec.enum || !Number.isFinite(n) || n < spec.minimum || n > spec.maximum) throw new Refused('Invalid screen rule');
    return [key, n];
  });
  const rows = [];
  let next = 0;
  async function worker() {
    while (next < markets.length) {
      const i = next++, { symbol } = markets[i];
      let match = null;
      try { match = matches((await read(symbol, '1d', { count: 400 })).bars, rules); }
      catch { /* One failed source must not hide the other markets. */ }
      rows[i] = { symbol, status: match == null ? 'no answer' : match ? 'match' : 'no match' };
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  return { rows };
}
