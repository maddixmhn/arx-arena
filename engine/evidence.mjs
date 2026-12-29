// What happened after a signal in the past, with costs, and whether that is more than luck.
import { range } from './strategies.mjs';

/** Rules every trade here follows. Distances are in average true ranges (ATR), time in bars. */
export const PLAN = { stop: 1.5, target: 3, bars: 30 };

/** Chance that a standard normal value is above z. */
export function upperTail(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = 0.3989422804 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? p : 1 - p;
}

/** Wilson interval of a share, 95%. */
export function wilson(wins, n, z = 1.96) {
  if (!n) return [0, 1];
  const p = wins / n, d = 1 + (z * z) / n, mid = (p + (z * z) / (2 * n)) / d, half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

/**
 * Plays every signal of one direction: in at the next open, out at the stop, the target or the time limit.
 * When a bar touches both, the stop counts. One trade at a time. Results are in R: 1 R is the amount at risk.
 */
export function play(bars, signals, dir, { cost = 0.001, plan = PLAN, atr = range(bars) } = {}) {
  const trades = [];
  for (let i = 0; i < bars.length - 1; i++) {
    if (signals[i] !== dir || !atr[i]) continue;
    const entry = bars[i + 1].open, risk = plan.stop * atr[i];
    const stop = entry - dir * risk, target = entry + dir * plan.target * atr[i], last = i + plan.bars;
    let exit = null, j = i + 1;
    for (; j < bars.length && exit == null; j++) {
      const b = bars[j], gap = dir * (b.open - stop) <= 0;
      if (gap) exit = b.open;
      else if (dir === 1 ? b.low <= stop : b.high >= stop) exit = stop;
      else if (dir === 1 ? b.high >= target : b.low <= target) exit = target;
      else if (j >= last) exit = b.close;
    }
    if (exit == null) break; // still open: its result is not known
    trades.push({ in: bars[i + 1].time, out: bars[j - 1].time, r: (dir * (exit - entry) - cost * entry) / risk });
    i = j - 2; // the bar of the exit may give the next signal
  }
  return trades;
}

export function summary(trades) {
  const n = trades.length, r = trades.map((t) => t.r), mean = n ? r.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const wins = r.filter((x) => x > 0).length;
  let sum = 0, peak = 0, fall = 0;
  for (const x of r) { sum += x; peak = Math.max(peak, sum); fall = Math.max(fall, peak - sum); }
  return { trades: n, wins, winRate: n ? wins / n : null, winRange: wilson(wins, n), averageR: mean, totalR: sum, worstFallR: fall, luck: sd ? upperTail(mean / (sd / Math.sqrt(n))) : 1 };
}

/**
 * A signal counts as proven only when all of these hold: enough trades, a gain after costs over the whole past,
 * a gain in the newest 30% too, a result too good to be the luckiest of all the ideas tried, and more than
 * `base`: the average of simply entering again and again in the same direction. A rising market lifts every buyer.
 */
export function prove(trades, ideas, base = 0) {
  const all = summary(trades), cut = Math.floor(trades.length * 0.7), recent = summary(trades.slice(cut));
  const reasons = [];
  if (all.trades < 30) reasons.push(`only ${all.trades} past trades, 30 needed`);
  if (all.averageR <= 0) reasons.push('lost money after costs');
  if (recent.averageR <= 0) reasons.push('lost money in the newest 30% of its trades');
  if (all.luck > 0.05 / ideas) reasons.push('could be luck');
  if (all.averageR > 0 && all.averageR <= base) reasons.push('no better than entering at any time');
  return { proven: !reasons.length, reasons, all, recent, base };
}
