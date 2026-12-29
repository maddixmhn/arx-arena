// Once a week the Seer seals what it foretells for the coming year. The seals are opened when their day comes.
// node scripts/seer-record.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';
import { candles } from '../engine/data.mjs';
import { foretell, SPANS } from '../engine/seer.mjs';

export const DAYS = { crypto: 365, iran: 300, other: 252 }, WEEK = 7 * 864e5;
const LIST = ['^GSPC', '^IXIC', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'GC=F', 'CL=F', 'EURUSD=X', 'AAPL', 'NVDA', 'TSLA', 'IR:USD', 'IR:GOLD-18K'];
export const perYear = (m) => (m.source === 'binance' ? DAYS.crypto : m.source === 'iran' ? DAYS.iran : DAYS.other);
/** Opens each seal whose day has come, with the first price on or after that day. */
export function open(seals, symbol, bars) {
  for (const s of seals) if (s.symbol === symbol) for (const [k, y] of Object.entries(SPANS)) { if (s.truth?.[k] != null) continue; const b = bars.find((x) => x.time >= s.from + y * 365.25 * 864e5); if (b) (s.truth ??= {})[k] = b.close; }
  return seals;
}
export function mark(seals) {
  return Object.fromEntries(Object.keys(SPANS).map((k) => { const l = seals.filter((s) => s.truth?.[k] != null), q = (s, x) => s.spans[k].levels.find(([v]) => v === x)[1]; return [k, { count: l.length, in90: l.length ? l.filter((s) => s.truth[k] >= q(s, 0.05) && s.truth[k] <= q(s, 0.95)).length / l.length : null, side: l.length ? l.filter((s) => (s.truth[k] > s.price) === (s.spans[k].rise > 0.5)).length / l.length : null }]; }));
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const file = path.join(process.argv[2] || 'record', 'seer.json'), old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { seals: [] }, now = Date.now(); if (now - (old.updated || 0) < 20 * 36e5) { console.log('Read less than a day ago'); process.exit(0); }
  const { seals } = old, fresh = now - Math.max(0, ...seals.map((s) => s.made)) >= WEEK - 36e5;
  for (const symbol of LIST) try { const { market, bars } = await candles(symbol, '1d', { count: 30000 }); open(seals, symbol, bars); if (fresh) { const f = foretell(bars.map((b) => b.close), perYear(market)); seals.push({ symbol, name: market.name, made: now, from: bars.at(-1).time, price: f.price, spans: Object.fromEntries(Object.entries(f.spans).map(([k, s]) => [k, { rise: +s.rise.toFixed(3), levels: s.levels.map(([q, v]) => [q, +v.toPrecision(6)]) }])) }); } } catch (e) { console.error(symbol, e.message); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify({ updated: now, marks: mark(seals), seals })}\n`); console.log(seals.length, 'seals');
}
