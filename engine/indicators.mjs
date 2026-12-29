// Indicators over arrays, oldest first. A value is null until there are enough bars for it.
const blank = (n) => new Array(n).fill(null);

export function sma(x, n) {
  const out = blank(x.length);
  let sum = 0, seen = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] == null) { sum = 0; seen = 0; continue; }
    sum += x[i]; seen++;
    if (seen > n) sum -= x[i - n];
    if (seen >= n) out[i] = sum / n;
  }
  return out;
}

/** Exponential mean that starts from a simple mean. `k` is the weight of the newest value. */
function smooth(x, n, k) {
  const out = blank(x.length);
  let sum = 0, seen = 0, last = null;
  for (let i = 0; i < x.length; i++) {
    if (x[i] == null) continue;
    if (last == null) { sum += x[i]; if (++seen === n) out[i] = last = sum / n; } else out[i] = last += k * (x[i] - last);
  }
  return out;
}
export const ema = (x, n) => smooth(x, n, 2 / (n + 1));
export const wilder = (x, n) => smooth(x, n, 1 / n);

export function rsi(close, n = 14) {
  const move = close.map((c, i) => (i ? c - close[i - 1] : null));
  const up = wilder(move.map((m) => (m == null ? null : Math.max(m, 0))), n);
  const down = wilder(move.map((m) => (m == null ? null : Math.max(-m, 0))), n);
  return up.map((u, i) => (u == null ? null : u + down[i] === 0 ? 50 : (100 * u) / (u + down[i])));
}

export const trueRange = (bars) => bars.map((b, i) => (i
  ? Math.max(b.high, bars[i - 1].close) - Math.min(b.low, bars[i - 1].close) : b.high - b.low));
export const atr = (bars, n = 14) => wilder(trueRange(bars), n);

export function macd(close, fast = 12, slow = 26, signal = 9) {
  const a = ema(close, fast), b = ema(close, slow);
  const line = close.map((_, i) => (a[i] == null || b[i] == null ? null : a[i] - b[i]));
  const sig = ema(line, signal);
  return { line, signal: sig, hist: line.map((l, i) => (sig[i] == null ? null : l - sig[i])) };
}

export function bollinger(close, n = 20, k = 2) {
  const mid = sma(close, n), sq = sma(close.map((c) => c * c), n);
  const dev = mid.map((m, i) => (m == null ? null : Math.sqrt(Math.max(sq[i] - m * m, 0))));
  return { mid, upper: mid.map((m, i) => (m == null ? null : m + k * dev[i])), lower: mid.map((m, i) => (m == null ? null : m - k * dev[i])),
    width: mid.map((m, i) => (m == null ? null : (2 * k * dev[i]) / m)) };
}

/** Highest or lowest of the `n` values up to and including each one. */
export function extreme(x, n, pick) {
  const out = blank(x.length);
  for (let i = n - 1; i < x.length; i++) { let v = x[i]; for (let j = i - n + 1; j < i; j++) v = pick(v, x[j]); out[i] = v; }
  return out;
}
export const highest = (x, n) => extreme(x, n, Math.max);
export const lowest = (x, n) => extreme(x, n, Math.min);

export function stochastic(bars, n = 14, d = 3) {
  const hi = highest(bars.map((b) => b.high), n), lo = lowest(bars.map((b) => b.low), n);
  const k = bars.map((b, i) => (hi[i] == null ? null : hi[i] === lo[i] ? 50 : (100 * (b.close - lo[i])) / (hi[i] - lo[i])));
  return { k, d: sma(k, d) };
}

export function adx(bars, n = 14) {
  const plus = [], minus = [];
  bars.forEach((b, i) => {
    const up = i ? b.high - bars[i - 1].high : 0, down = i ? bars[i - 1].low - b.low : 0;
    plus.push(up > down && up > 0 ? up : 0); minus.push(down > up && down > 0 ? down : 0);
  });
  const p = wilder(plus, n), m = wilder(minus, n), range = atr(bars, n);
  const pdi = p.map((v, i) => (range[i] ? (100 * v) / range[i] : null)), mdi = m.map((v, i) => (range[i] ? (100 * v) / range[i] : null));
  return { pdi, mdi, adx: wilder(pdi.map((v, i) => (v == null ? null : v + mdi[i] === 0 ? 0 : (100 * Math.abs(v - mdi[i])) / (v + mdi[i]))), n) };
}

/** Direction of the Supertrend line: 1 up, -1 down. */
export function supertrend(bars, n = 10, k = 3) {
  const range = atr(bars, n), dir = blank(bars.length);
  let upper = Infinity, lower = -Infinity, d = 1;
  for (let i = 1; i < bars.length; i++) {
    if (range[i] == null) continue;
    const mid = (bars[i].high + bars[i].low) / 2, u = mid + k * range[i], l = mid - k * range[i], prev = bars[i - 1].close;
    upper = u < upper || prev > upper ? u : upper;
    lower = l > lower || prev < lower ? l : lower;
    if (bars[i].close > upper) d = 1; else if (bars[i].close < lower) d = -1;
    dir[i] = d;
  }
  return dir;
}
