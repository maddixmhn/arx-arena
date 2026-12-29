// The Seer: not one future but thousands, each built from pieces of the real past. All of them are possible until the day comes.
// It gives chances, never a single price, and its chances are checked against every year it could have foretold before.

/** Repeatable random numbers, so the same past always gives the same answer. */
const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const SPANS = { week: 1 / 52, month: 1 / 12, quarter: 1 / 4, half: 1 / 2, year: 1 };
export const LEVELS = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95];
const at = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

/** closes: one a day, oldest first. perYear: trading days in a year of this market. */
export function futures(closes, perYear, { paths = 2000, block = 20, trust = 0.5, seed = 7 } = {}) {
  const r = []; for (let i = 1; i < closes.length; i++) r.push(Math.log(closes[i] / closes[i - 1])); const n = r.length, mean = r.reduce((a, x) => a + x, 0) / n, sd = Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / n) || 1e-9;
  let v = sd ** 2; for (let i = Math.max(0, n - 250); i < n; i++) v = 0.97 * v + 0.03 * (r[i] - mean) ** 2; const now = Math.sqrt(v) / sd, drift = trust * mean, days = Math.round(perYear), rnd = dice(seed), marks = Object.fromEntries(Object.entries(SPANS).map(([k, y]) => [k, Math.max(1, Math.round(y * perYear))]));
  const ends = Object.fromEntries(Object.keys(marks).map((k) => [k, new Float64Array(paths)])), falls = new Float64Array(paths), highs = new Float64Array(paths), lows = new Float64Array(paths), sample = [], calm = Array.from({ length: days }, (_, d) => 1 + (now - 1) * Math.exp(-d / (perYear / 6)));
  for (let p = 0; p < paths; p++) {
    let x = 0, top = 0, fall = 0, low = 0, j = 0, left = 0; const line = p < 60 ? [0] : null;
    for (let d = 0; d < days; d++) { if (!left) { j = Math.floor(rnd() * n); left = block; } x += (r[j] - mean) * calm[d] + drift; j = (j + 1) % n; left--; if (x > top) top = x; if (x < low) low = x; if (top - x > fall) fall = top - x; for (const k in marks) if (marks[k] === d + 1) ends[k][p] = x; if (line && (d + 1) % Math.max(1, Math.round(days / 52)) === 0) line.push(x); }
    falls[p] = 1 - Math.exp(-fall); highs[p] = top; lows[p] = low; if (line) sample.push(line);
  }
  for (const k in ends) ends[k].sort(); falls.sort(); return { ends, falls, highs, lows, sample, days, heat: now };
}
const share = (l, f) => { let k = 0; for (const x of l) k += f(x); return k / l.length; };

/** What the Seer says for each span, with the chance of a rise, the ordinary range and the bad luck on the way. */
export function foretell(closes, perYear, options) {
  const f = futures(closes, perYear, options), price = closes.at(-1), to = (x) => price * Math.exp(x);
  return { price, heat: f.heat, spans: Object.fromEntries(Object.entries(f.ends).map(([k, l]) => [k, { rise: share(l, (x) => x > 0), levels: LEVELS.map((q) => [q, to(at(l, q))]) }])),
    year: { double: share(f.highs, (x) => x >= Math.log(2)), plus20: share(f.highs, (x) => x >= Math.log(1.2)), minus20: share(f.lows, (x) => x <= Math.log(0.8)), half: share(f.lows, (x) => x <= Math.log(0.5)), fall: at(f.falls, 0.5), badFall: at(f.falls, 0.9) }, paths: f.sample.map((l) => l.map((x) => to(x))) };
}
/** Goes back in time, foretells from what was known then, and counts how often the truth was inside. */
export function trial(closes, perYear, span = 'year', { every = Math.round(perYear / 4), least = Math.round(perYear * 3), paths = 400, ...rest } = {}) {
  const h = Math.max(1, Math.round(SPANS[span] * perYear)), out = { count: 0, in80: 0, in90: 0, below: 0, brier: 0, plain: 0, rose: 0 };
  for (let i = least; i + h < closes.length; i += every) { const past = closes.slice(0, i + 1), l = futures(past, perYear, { paths, ...rest }).ends[span], x = Math.log(closes[i + h] / closes[i]), p = share(l, (v) => v > 0), up = +(x > 0); out.count++; out.in80 += x >= at(l, 0.1) && x <= at(l, 0.9); out.in90 += x >= at(l, 0.05) && x <= at(l, 0.95); out.below += x < at(l, 0.1); out.brier += (p - up) ** 2; out.plain += 0.25; out.rose += up; }
  const c = out.count || 1; return { count: out.count, years: out.count / 4, in80: out.in80 / c, in90: out.in90 / c, below: out.below / c, brier: out.brier / c, rose: out.rose / c };
}

const SAYINGS = {
  'Sell in May and go away': { when: 'November to April', test: (d) => d.month >= 10 || d.month <= 3 }, 'The trend is your friend': { when: 'above the average of 200 days', test: (d) => d.trend }, 'Buy when there is blood in the streets': { when: 'more than 20% under the peak', test: (d) => d.under > 0.2 },
  'Never catch a falling knife': { when: 'not after a week that lost 5% or more', test: (d) => d.week > -0.05 }, 'Do not trade on Mondays': { when: 'every day but Monday', test: (d) => d.day !== 1 }, 'The Santa Claus rally': { when: 'the last 5 days of December and first 2 of January', test: (d) => (d.month === 11 && d.date >= 25) || (d.month === 0 && d.date <= 3) },
};
/** Old sayings against the record: the average day when the saying holds, and when it does not. */
export function sayings(bars) {
  const c = bars.map((b) => b.close), acc = Object.fromEntries(Object.keys(SAYINGS).map((k) => [k, [[], []]])); let sum = 0, peak = 0;
  for (let i = 0; i < c.length - 1; i++) { sum += c[i] - (i >= 200 ? c[i - 200] : 0); peak = Math.max(peak, c[i]); if (i < 200) continue; const t = new Date(bars[i + 1].time), d = { month: t.getUTCMonth(), date: t.getUTCDate(), day: t.getUTCDay(), trend: c[i] > sum / 200, under: 1 - c[i] / peak, week: c[i] / c[i - 5] - 1 }, x = Math.log(c[i + 1] / c[i]); for (const k in SAYINGS) acc[k][SAYINGS[k].test(d) ? 0 : 1].push(x); }
  const stat = (l) => { const m = l.reduce((a, x) => a + x, 0) / l.length; return { m, v: l.reduce((a, x) => a + (x - m) ** 2, 0) / l.length / l.length }; };
  return Object.entries(acc).map(([name, [a, b]]) => { const x = stat(a), y = stat(b), z = (x.m - y.m) / Math.sqrt(x.v + y.v); return { name, when: SAYINGS[name].when, days: a.length, held: Math.exp(x.m * 252) - 1, other: Math.exp(y.m * 252) - 1, z, verdict: z > 2.64 ? 'holds' : z < -2.64 ? 'the opposite holds' : z > 1.5 ? 'perhaps' : 'not shown' }; });
}
