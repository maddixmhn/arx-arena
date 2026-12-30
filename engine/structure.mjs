// Market structure as exact rules: swings, breaks, gaps, sweeps, blocks. Bars oldest first, all closed.
// Every event carries `at`, the bar at whose close it was known. Nothing here reads a later bar, so a test on the past is fair.
import { atr } from './indicators.mjs';

/** The rules in numbers. They are defaults, not truths: whoever trades with them decides them. */
export const RULES = {
  wing: 3, // bars on both sides that must be lower (higher) for a swing
  strong: 1.5, // body of a strong bar, in average ranges
  gap: 0.1, // smallest price gap worth a mark, in average ranges
};

export function structure(bars, rules = {}) {
  const { wing, strong, gap } = { ...RULES, ...rules }, range = atr(bars, 14), events = [];
  let trend = 0, high = null, low = null; // the newest swings nobody has closed beyond
  const add = (kind, side, at, more) => events.push({ kind, side, at, time: bars[at].time, ...more });
  const isSwing = (i, up) => {
    const v = (b) => (up ? b.high : -b.low);
    for (let k = 1; k <= wing; k++) if (v(bars[i - k]) >= v(bars[i]) || v(bars[i + k]) > v(bars[i])) return false;
    return true;
  };
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], r = range[i - 1];
    // 1. levels that were known before this bar
    for (const up of [true, false]) {
      const s = up ? high : low;
      if (!s) continue;
      const beyond = up ? b.close > s.price : b.close < s.price, touched = up ? b.high > s.price : b.low < s.price, side = up ? 1 : -1;
      if (beyond) {
        add(trend === -side ? 'turn' : 'break', side, i, { price: s.price, from: s.i });
        if (r && Math.abs(b.close - b.open) >= strong * r) {
          let k = i - 1;
          while (k > s.i && (bars[k].close - bars[k].open) * side >= 0) k--;
          if (k > s.i) add('block', side, i, { from: k, low: bars[k].low, high: bars[k].high });
        }
        trend = side;
        if (up) high = null; else low = null;
      } else if (touched && !s.swept) { s.swept = true; add('sweep', -side, i, { price: s.price, from: s.i }); }
    }
    // 2. a gap between the first and the third bar
    if (i >= 2 && r) {
      const a = bars[i - 2];
      if (b.low - a.high >= gap * r) add('gap', 1, i, { from: i - 2, low: a.high, high: b.low });
      else if (a.low - b.high >= gap * r) add('gap', -1, i, { from: i - 2, low: b.high, high: a.low });
    }
    // 3. a swing is only known when `wing` bars have closed after it
    const j = i - wing;
    if (j >= wing) for (const up of [true, false]) if (isSwing(j, up)) {
      const s = { i: j, price: up ? bars[j].high : bars[j].low, swept: false };
      if (up) high = s; else low = s;
      add('swing', up ? 1 : -1, i, { price: s.price, from: j });
    }
  }
  return { events, trend, high: high && { price: high.price, from: high.i }, low: low && { price: low.price, from: low.i } };
}

/** The time of the first later bar that went all the way through a zone, or null while it is open. */
export function filledAt(bars, zone) {
  for (let i = zone.at + 1; i < bars.length; i++) if (zone.side > 0 ? bars[i].low <= zone.low : bars[i].high >= zone.high) return bars[i].time;
  return null;
}

/** Zones (gaps and blocks) price has not come back through yet, newest first. */
export const openZones = (bars, events, most = 6) => events.filter((e) => (e.kind === 'gap' || e.kind === 'block') && filledAt(bars, e) == null).slice(-most).reverse();

/** Does an event help? Share of times price stood on its side `after` bars later, against how often any bar did. */
export function worth(bars, events, after = 10) {
  const moved = (i, side) => (bars[i + after].close - bars[i].close) * side > 0, last = bars.length - after;
  const usual = { 1: 0, '-1': 0 };
  for (let i = 0; i < last; i++) for (const side of [1, -1]) usual[side] += moved(i, side) / last;
  const out = [];
  for (const kind of ['break', 'turn', 'sweep', 'gap', 'block']) for (const side of [1, -1]) {
    const seen = events.filter((e) => e.kind === kind && e.side === side && e.at < last), n = seen.length;
    if (!n) continue;
    const right = seen.filter((e) => moved(e.at, side)).length / n, p = usual[side], doubt = 1.96 * Math.sqrt((p * (1 - p)) / Math.max(1, n / after)); // outcomes overlap, so fewer count
    out.push({ kind, side, count: n, right, usual: p, better: n >= 30 && right - p > doubt });
  }
  return out;
}

/** Volume by price: where trading happened, its busiest price and the band that holds 70% of it. */
export function profile(bars, rows = 48, share = 0.7) {
  const low = Math.min(...bars.map((b) => b.low)), high = Math.max(...bars.map((b) => b.high)), step = (high - low) / rows, by = new Array(rows).fill(0);
  if (!(step > 0) || !bars.some((b) => b.volume > 0)) return null;
  for (const b of bars) {
    const a = Math.min(rows - 1, Math.floor((b.low - low) / step)), z = Math.min(rows - 1, Math.floor((b.high - low) / step));
    for (let k = a; k <= z; k++) by[k] += (b.volume || 0) / (z - a + 1);
  }
  const total = by.reduce((x, y) => x + y, 0), top = by.indexOf(Math.max(...by));
  let from = top, to = top, held = by[top];
  while (held < share * total) { const below = by[from - 1] ?? -1, above = by[to + 1] ?? -1; if (above >= below) held += by[++to]; else held += by[--from]; }
  return { low, step, rows: by.map((v) => v / total), busiest: low + (top + 0.5) * step, from: low + from * step, to: low + (to + 1) * step };
}
