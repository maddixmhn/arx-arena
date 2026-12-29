// The ten-minute trade of today: what to do at this moment, from the opening of New York.
import fs from 'node:fs';
import { candles } from '../engine/data.mjs';
import { prove, summary } from '../engine/evidence.mjs';
import { nextOpen, openingDay, openings } from '../engine/session.mjs';

export const OPENING = [
  { symbol: 'QQQ', name: 'Nasdaq 100', also: 'NAS100, US100, NQ', cost: 0.0001 }, { symbol: 'SPY', name: 'S&P 500', also: 'US500, SPX500, ES', cost: 0.0001 }, { symbol: 'IWM', name: 'Russell 2000', also: 'US2000, RTY', cost: 0.0001 },
];
const IDEAS = 72; // forms and markets that were tried before this one was chosen; luck is judged against all of them
const saved = (() => { try { return JSON.parse(fs.readFileSync(new URL('../history/openings.json', import.meta.url), 'utf8')); } catch { return {}; } })();
const MIN = 60000;

/** What to do now, from today's five-minute bars. `bars` may end with the bar that is still moving. */
export function phase(bars, open, now, cost) {
  if (now < open) return { step: 'before', until: open };
  const day = bars.filter((b) => b.time >= open && b.time < open + 45 * MIN);
  if (!day.length) return now < open + 6 * MIN ? { step: 'range', until: open + 5 * MIN } : { step: 'closed' };
  if (now < open + 45 * MIN && now - day.at(-1).time > 8 * MIN) return { step: 'late', late: Math.round((now - day.at(-1).time) / MIN) - 5 }; // an old price must never say "go"
  const { high, low } = day[0]; if (now < open + 5 * MIN) return { step: 'range', until: open + 5 * MIN, high, low };
  const r = openingDay(day, cost);
  if (r?.side) {
    const closeAt = r.in + 10 * MIN, last = day.at(-1).close, trade = { side: r.side, entry: r.entry, stop: r.stop, enteredAt: r.in, closeAt, high, low };
    const hit = r.exit != null && r.exit === r.stop;
    if (now < closeAt && !hit) return { step: 'trade', until: closeAt, ...trade, price: last, r: ((r.side === 'long' ? 1 : -1) * (last - r.entry)) / Math.abs(r.entry - r.stop) };
    return { step: 'done', ...trade, exit: r.exit ?? last, r: r.r ?? null, why: hit ? 'The stop was hit' : 'Ten minutes are over' };
  }
  return now < open + 35 * MIN ? { step: 'armed', until: open + 35 * MIN, high, low, price: day.at(-1).close } : { step: 'none', high, low };
}

export async function today(now = Date.now()) {
  const open = nextOpen(now);
  const rows = await Promise.all(OPENING.map(async (m) => {
    try {
      const c = await candles(m.symbol, '5m', { count: 20000, now }), all = c.moving ? [...c.bars, c.moving] : c.bars;
      const days = new Map((saved[m.symbol] || []).map((d) => [d.date, d])); for (const d of openings(c.bars.filter((b) => b.time < open), m.cost)) if (!d.open) days.set(d.date, d);
      const list = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), trades = list.filter((d) => d.r != null), p = prove(trades, IDEAS), side = (s) => summary(trades.filter((t) => t.side === s));
      const grade = p.proven ? 'proven' : p.all.averageR > 0 && p.recent.averageR > 0 && p.all.winRange[0] > 0.5 ? 'promising' : 'weak';
      return { ...m, now: phase(all, open, now, m.cost), grade, reasons: p.reasons, past: { days: list.length, ...p.all, recentR: p.recent.averageR, long: side('long').winRate, short: side('short').winRate }, last: trades.slice(-12).map(({ date, side: s, r }) => ({ date, side: s, r })) };
    } catch { return { ...m, now: { step: 'nodata' }, grade: 'weak', past: null, last: [] }; }
  }));
  const rank = { proven: 0, promising: 1, weak: 2 };
  rows.sort((a, b) => rank[a.grade] - rank[b.grade] || (b.past?.averageR ?? -9) - (a.past?.averageR ?? -9));
  return { open, time: now, indicator: 'Opening range breakout, first 5 minutes', minutes: 10, rows,
    rule: ['Wait for the first 5-minute candle of New York to close.', 'Price goes above its high: long. Below its low: short.', 'Stop at the other end of that candle.', 'Close after the second candle, 5 to 10 minutes later, or at the stop.', 'No break within 30 minutes: no trade today.'] };
}
