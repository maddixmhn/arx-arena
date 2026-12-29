// The short trade: "I have ten minutes today. What, when, which side, and when do I close?"
import { decide } from './decide.mjs';

const DAY = 86400000;
/** Stop, target and time limit for a trade of some minutes on one-minute bars. Moves grow with the square root of time. */
export const shortPlan = (minutes) => ({ stop: 0.6 * Math.sqrt(minutes), target: 0.9 * Math.sqrt(minutes), bars: minutes });

const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/**
 * The times of day when a market really moves. For each start time, the reach (high to low) of the next `minutes`
 * on every past day, divided by the cost of a trade. A time counts only if it beats the usual reach of the market
 * in the older half of the days and in the newer half.
 */
export function windows(bars, minutes, cost, step = 5) {
  const width = Math.max(1, Math.round(minutes / step)), slots = new Map();
  for (let i = 0; i + width <= bars.length; i++) {
    const end = bars[i + width - 1]; if (end.time - bars[i].time !== (width - 1) * step * 60000) continue; // a gap in trading
    let hi = -Infinity, lo = Infinity; for (let j = i; j < i + width; j++) { hi = Math.max(hi, bars[j].high); lo = Math.min(lo, bars[j].low); }
    const at = (bars[i].time % DAY) / 60000; if (!slots.has(at)) slots.set(at, []); slots.get(at).push(hi / lo - 1);
  }
  const usual = middle([...slots.values()].flat()), out = [];
  for (const [at, l] of slots) {
    if (l.length < 20) continue;
    const half = l.length >> 1, old = middle(l.slice(0, half)), fresh = middle(l.slice(half)), reach = middle(l);
    if (old > usual * 1.15 && fresh > usual * 1.15) out.push({ at, reach, days: l.length, costs: reach / cost, times: reach / usual });
  }
  out.sort((a, b) => b.reach - a.reach);
  const best = []; for (const w of out) if (best.every((b) => Math.abs(b.at - w.at) >= Math.max(30, minutes))) { best.push(w); if (best.length === 4) break; }
  return { usual, usualCosts: usual / cost, best };
}

/** Minutes until the next start of a window, 0 while it is open. */
export function wait(at, minutes, now) { const m = (now % DAY) / 60000, d = (at - m + 1440) % 1440; return d > 1440 - minutes ? 0 : d; }

/** What one market says for a trade of `minutes`, starting now. */
export function shortTrade(bars, { minutes = 10, cost, account, riskShare }) {
  const d = decide(bars, { cost, account, riskShare, plan: shortPlan(minutes) });
  const live = d.ideas.filter((i) => i.age != null).sort((a, b) => b.all.averageR - a.all.averageR)[0] || null;
  return { ...d, live, ideas: undefined, proven: d.ideas.filter((i) => i.proven).map((i) => ({ name: i.name, direction: i.direction, trades: i.all.trades, won: i.all.winRate, averageR: i.all.averageR })), best: [...d.ideas].filter((i) => i.all.trades >= 30).sort((a, b) => b.all.averageR - a.all.averageR)[0] || null };
}

/** Follows an open trade: hold, or close and why. */
export function follow(trade, price, now) {
  const dir = trade.side === 'long' ? 1 : -1, r = (dir * (price - trade.entry)) / Math.abs(trade.entry - trade.stop), left = trade.closeAt - now;
  const close = dir * (price - trade.stop) <= 0 ? 'The stop is hit' : dir * (trade.target - price) <= 0 ? 'The target is reached' : left <= 0 ? 'The time is over' : null;
  return { action: close ? 'close' : 'hold', why: close || 'Between stop and target, time left', r, left: Math.max(0, left) };
}

// The break of the first five minutes of New York (opening range breakout), held for ten minutes.
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
function newYork(time) { const p = Object.fromEntries(clock.formatToParts(time).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, minute: p.hour * 60 + +p.minute, weekend: p.weekday === 'Sat' || p.weekday === 'Sun' }; }
const FIVE = 300000, OPEN = 570;

/** The next opening of New York at or after the start of today there, in ms. Holidays are not known here. */
export function nextOpen(now) {
  for (let k = 0; k < 6; k++) {
    const t = now + k * DAY, n = newYork(t); if (n.weekend) continue;
    const open = Math.floor(t / 60000) * 60000 - (n.minute - OPEN) * 60000; // a clock change on a weekday morning does not happen in New York
    if (open + 40 * 60000 > now) return open;
  }
  return null;
}

/** One day: `bars` starts at the opening bar. Enter within 30 minutes of the range, hold two bars. A bar that touches both sides is a loss. */
export function openingDay(bars, cost) {
  const [first] = bars; if (!first) return null;
  const { high: hi, low: lo } = first, risk = hi - lo; if (!(risk > 0)) return null;
  for (let k = 1; k <= 6 && k < bars.length; k++) {
    const b = bars[k], up = b.high > hi, down = b.low < lo; if (!up && !down) continue;
    const dir = up ? 1 : -1, entry = up ? Math.max(hi, b.open) : Math.min(lo, b.open), stop = up ? lo : hi, size = Math.abs(entry - stop);
    const done = (exit, at) => ({ date: newYork(first.time).date, side: up ? 'long' : 'short', entry, stop, exit, in: b.time, out: at, r: (dir * (exit - entry) - cost * entry) / size });
    if (up && down) return done(stop, b.time);
    const n = bars[k + 1]; if (!n) return { date: newYork(first.time).date, side: up ? 'long' : 'short', entry, stop, in: b.time, open: true };
    if (dir * (n.open - stop) <= 0) return done(n.open, n.time);
    if (up ? n.low <= stop : n.high >= stop) return done(stop, n.time);
    return done(n.close, n.time + FIVE);
  }
  return { date: newYork(first.time).date, side: null };
}

export function openings(bars, cost) {
  const days = [];
  bars.forEach((b, i) => {
    const n = newYork(b.time); if (n.weekend || n.minute !== OPEN) return;
    const day = [b]; for (let k = 1; k < 9 && bars[i + k]?.time === b.time + k * FIVE; k++) day.push(bars[i + k]);
    const r = openingDay(day, cost); if (r) days.push(r);
  });
  return days;
}
