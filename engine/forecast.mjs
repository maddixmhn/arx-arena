// Forecasts that are marked on their own past. The formulas are explained in docs/FORECAST.md.
//
// Range: how far the price may go in h bars. Volatility times a factor learned from past misses (adaptive conformal
// inference, Gibbs and Candès 2021), so that the wanted share of past outcomes, 90% by default, fell inside.
// Direction: three models that vote, weighted by how well each did so far (Hedge, Freund and Schapire 1997).
// Every number in the marks comes from a forecast made only with the bars before it.
import { ema, rsi, sma } from './indicators.mjs';
import { upperTail, wilson } from './evidence.mjs';

const sigmoid = (x) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
const clip = (p) => Math.max(0.02, Math.min(0.98, p));

/** Volatility of the next bar, in log return: a blend of close to close (EWMA) and high to low (Parkinson 1980). */
export function volatility(bars, lambda = 0.94) {
  const out = new Array(bars.length).fill(null); let a = null, b = null;
  for (let i = 1; i < bars.length; i++) {
    const r = Math.log(bars[i].close / bars[i - 1].close) ** 2, p = Math.log(bars[i].high / bars[i].low) ** 2 / (4 * Math.LN2);
    a = a == null ? r : lambda * a + (1 - lambda) * r; b = b == null ? p : lambda * b + (1 - lambda) * p;
    if (i >= 20) out[i] = Math.sqrt(Math.max((a + b) / 2, 1e-12));
  }
  return out;
}

/** The value below which a share q of the sorted list lies. */
const quantile = (sorted, q) => sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil(q * (sorted.length + 1)) - 1))];
function insert(list, v) { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] < v) lo = m + 1; else hi = m; } list.splice(lo, 0, v); }
function drop(list, v) { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] < v) lo = m + 1; else hi = m; } list.splice(lo, 1); }

export function rangeForecast(bars, h, share = 0.9, { window = Math.min(3000, 500 + 100 * h), gain = 0.02 / Math.sqrt(h) } = {}) {
  const vol = volatility(bars), c = bars.map((b) => b.close), last = bars.length - 1, root = Math.sqrt(h);
  const up = [], down = [], queue = [], side = (1 - share) / 2; // scores above and below, kept sorted
  let missUp = side, missDown = side, inside = 0, marked = 0, width = 0;
  const pending = [], make = (i) => ({ hi: c[i] * Math.exp(quantile(up, 1 - missUp) * vol[i] * root), lo: c[i] * Math.exp(-quantile(down, 1 - missDown) * vol[i] * root) });
  for (let i = 20; i <= last; i++) {
    const past = i - h;
    if (past >= 20) { // the result of the forecast made h bars ago is known now
      const s = Math.log(c[i] / c[past]) / (vol[past] * root);
      const f = pending[past];
      if (f) {
        const high = c[i] > f.hi, low = c[i] < f.lo;
        missUp = Math.max(0.001, Math.min(0.4, missUp + gain * (side - high))); missDown = Math.max(0.001, Math.min(0.4, missDown + gain * (side - low)));
        marked++; inside += !high && !low; width += Math.log(f.hi / f.lo);
      }
      insert(up, s); insert(down, -s); queue.push(s); if (queue.length > window) { const old = queue.shift(); drop(up, old); drop(down, -old); }
    }
    if (up.length >= 60) pending[i] = make(i);
  }
  const f = pending[last]; if (!f || marked < 100) return null;
  return { bars: h, share, low: f.lo, high: f.hi, volatility: vol[last], tested: marked, inside: inside / marked, averageWidth: Math.exp(width / marked) - 1 };
}

/** What the direction models look at. Each value is known at the close of its bar. */
function features(bars) {
  const c = bars.map((b) => b.close), vol = volatility(bars), r2 = rsi(c, 2), r14 = rsi(c, 14), s50 = sma(c, 50), s200 = sma(c, 200), e = ema(c, 12), v20 = sma(bars.map((b) => b.volume || 0), 20);
  const squash = (x) => Math.tanh(x);
  return c.map((x, i) => (i < 200 || !vol[i] ? null : [
    1, squash(Math.log(x / c[i - 1]) / vol[i] / 2), squash(Math.log(x / c[i - 5]) / vol[i] / 4), squash(Math.log(x / c[i - 20]) / vol[i] / 8), squash(Math.log(x / c[i - 100]) / vol[i] / 18),
    (r2[i] - 50) / 50, (r14[i] - 50) / 25, squash((x / s50[i] - 1) / vol[i] / 6), squash((x / s200[i] - 1) / vol[i] / 12), squash((x / e[i] - 1) / vol[i] / 3), v20[i] ? squash((bars[i].volume / v20[i] - 1)) : 0,
  ]));
}

export function directionForecast(bars, h) {
  const c = bars.map((b) => b.close), x = features(bars), n = c.length, d = 11, w = new Array(d).fill(0), g = new Array(d).fill(1e-6);
  let ups = 1, seen = 2; const weight = [1, 1, 1], pending = [], marks = [], keep = [];
  const logistic = (f) => sigmoid(f.reduce((a, v, j) => a + v * w[j], 0));
  const flat = new Float64Array(n * d); x.forEach((f, i) => { if (f) flat.set(f, i * d); });
  /** Share of rises after the 40 most similar moments of the last 1500. */
  const alike = (i) => {
    const from = Math.max(200, i - h - 1500), to = i - h; if (to - from < 200) return null;
    const dist = new Float64Array(to - from + 1);
    for (let k = from; k <= to; k++) { let s = 0; for (let j = 1; j < d; j++) { const e = flat[k * d + j] - flat[i * d + j]; s += e * e; } dist[k - from] = s; }
    const limit = Float64Array.from(dist).sort()[39]; let up = 0, count = 0;
    for (let k = from; k <= to; k++) if (dist[k - from] <= limit) { count++; up += c[k + h] > c[k]; }
    return (up + 2) / (count + 4);
  };
  const every = Math.max(1, Math.floor((n - 200) / 700)); // similar moments are slow to find, so long histories are marked on a sample
  for (let i = 200; i < n; i++) {
    if (!x[i]) continue;
    const past = i - h;
    if (past >= 200 && x[past]) {
      const rose = c[i] > c[past] ? 1 : 0, p = pending[past];
      if (p) {
        p.votes.forEach((v, k) => { weight[k] = Math.max(1e-6, weight[k] * Math.exp(-0.05 * -Math.log(rose ? clip(v) : 1 - clip(v)))); });
        const total = weight[0] + weight[1] + weight[2]; weight.forEach((v, k) => { weight[k] = v / total; }); pending[past] = null;
        marks.push({ p: p.p, base: p.votes[0], rose });
      }
      const err = rose - logistic(x[past]); // Adagrad step
      for (let j = 0; j < d; j++) { const grad = err * x[past][j] - 0.0005 * w[j]; g[j] += grad * grad; w[j] += (0.05 * grad) / Math.sqrt(g[j]); }
      ups += rose; seen++;
    }
    if (i === n - 1 || (seen > 120 && (i - 200) % every === 0)) {
      const base = ups / seen, a = alike(i), votes = [base, logistic(x[i]), a ?? base]; // the vote is held until its result is known
      const total = weight[0] + weight[1] + weight[2]; pending[i] = { votes, p: votes.reduce((s, v, k) => s + v * weight[k], 0) / total };
    }
  }
  const now = pending[n - 1]; if (!now || marks.length < 100) return null;
  const right = marks.filter((m) => (m.p >= 0.5) === (m.rose === 1)).length, lazy = marks.filter((m) => (m.base >= 0.5) === (m.rose === 1)).length;
  const brier = marks.reduce((a, m) => a + (m.p - m.rose) ** 2, 0) / marks.length, plain = marks.reduce((a, m) => a + (m.base - m.rose) ** 2, 0) / marks.length;
  // How it did when it was about as sure as now
  const sure = Math.abs(now.p - 0.5), like = marks.filter((m) => Math.abs(m.p - 0.5) >= sure * 0.8 && (m.p >= 0.5) === (now.p >= 0.5)), hit = like.filter((m) => (m.p >= 0.5) === (m.rose === 1)).length;
  const free = Math.min(marks.length, (n - 200) / h), better = (right - lazy) / marks.length, z = better / Math.sqrt(0.5 / free); // results that share bars are not independent
  const useful = brier < plain && better > 0 && upperTail(z) < 0.05;
  return { bars: h, up: now.p, models: { base: now.votes[0], logistic: now.votes[1], alike: now.votes[2] }, weights: [...weight], tested: marks.length, right: right / marks.length, alwaysSame: lazy / marks.length, skill: 1 - brier / plain, useful, whenAsSure: { count: like.length, right: like.length ? hit / like.length : null, range: wilson(hit, like.length) } };
}

/** Chance that a random walk with this volatility touches a level within h bars (reflection principle). */
export const touch = (price, level, vol, h) => Math.min(1, 2 * upperTail(Math.abs(Math.log(level / price)) / (vol * Math.sqrt(h))));

export function forecast(bars, { horizons = [1, 5, 20], share = 0.9 } = {}) {
  if (bars.length < 400) return { ok: false, why: `Only ${bars.length} bars of history, 400 needed` };
  const last = bars.at(-1), steps = horizons.map((h) => ({ bars: h, range: rangeForecast(bars, h, share), direction: directionForecast(bars, h) }));
  return { ok: true, price: last.close, time: last.time, share, history: bars.length, steps };
}
