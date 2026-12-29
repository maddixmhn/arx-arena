// The Arena: a game against the market. Before each bar white says what will happen; then the market moves.
// Black is a brain of the same kind, on the same bars, that studies white and says when white will be wrong.
// Nothing here reads a bar before it has closed: a player answers first and learns afterwards.
import { rsi, sma } from './indicators.mjs';
import { wilson } from './evidence.mjs';

const sig = (x) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x)))), logit = (p) => Math.log(p / (1 - p)), clip = (p) => Math.max(0.02, Math.min(0.98, p)), cap = (x) => (Number.isFinite(x) ? Math.max(-3, Math.min(3, x)) : 0);
export const WARM = 120, WINDOWS = [10, 25, 50, 100];
/** What is asked about the next bar. */
export const QUESTIONS = { direction: 'Will it close higher?', size: 'Will it move more than usual?' };

/** What can be known when bar i has closed. Every value is about -3 to 3. */
export function facts(bars) {
  const n = bars.length, c = bars.map((b) => b.close), r = c.map((x, i) => (i ? Math.log(x / c[i - 1]) : 0)), a = r.map(Math.abs), vol = new Array(n).fill(0), slow = new Array(n).fill(0);
  for (let i = 1; i < n; i++) { vol[i] = i === 1 ? a[1] : 0.94 * vol[i - 1] + 0.06 * a[i]; slow[i] = i === 1 ? a[1] : 0.99 * slow[i - 1] + 0.01 * a[i]; }
  const m20 = sma(c, 20), rs = rsi(c, 14), v = bars.map((b) => Math.log(1 + (b.volume || 0))), v20 = sma(v, 20), daily = n > 2 && bars[n - 1].time - bars[n - 2].time >= 72e6;
  return bars.map((b, i) => {
    if (i < 61) return null; const s = vol[i] || 1e-9, back = (k) => cap(Math.log(c[i] / c[i - k]) / (s * Math.sqrt(k))), spot = (k) => { let hi = -Infinity, lo = Infinity; for (let j = i - k + 1; j <= i; j++) { hi = Math.max(hi, bars[j].high); lo = Math.min(lo, bars[j].low); } return hi > lo ? (2 * (c[i] - lo)) / (hi - lo) - 1 : 0; };
    const body = b.high > b.low ? (2 * (b.close - b.low)) / (b.high - b.low) - 1 : 0, flow = cap(v[i] - v20[i]), d = new Date(b.time), t = daily ? (2 * Math.PI * d.getUTCDay()) / 7 : (2 * Math.PI * (d.getUTCHours() + d.getUTCMinutes() / 60)) / 24;
    return { r1: cap(r[i] / s), r2: cap(r[i - 1] / s), r3: cap(r[i - 2] / s), m5: back(5), m20: back(20), m60: back(60), z: cap(Math.log(c[i] / m20[i]) / (s * 3)), rsi: ((rs[i] ?? 50) - 50) / 20, p20: spot(20), p60: spot(60), body, push: flow * Math.sign(r[i]), sin: Math.sin(t), cos: Math.cos(t), sin2: Math.sin(2 * t), cos2: Math.cos(2 * t),
      a1: cap(a[i] / s - 1), a2: cap(a[i - 1] / s - 1), reach: cap((Math.log(b.high / b.low) / s - 2) / 2), calm: cap(2 * Math.log(s / (slow[i] || 1e-9))), flow, wide: cap(Math.log(1 + a[i] / (slow[i] || 1e-9)) - 0.6) };
  });
}

const WAY = ['r1', 'r2', 'r3', 'm5', 'm20', 'm60', 'z', 'rsi', 'p20', 'p60', 'body', 'push'], CLOCK = ['sin', 'cos', 'sin2', 'cos2'], FORCE = ['a1', 'a2', 'reach', 'calm', 'flow', 'wide'];
/** White's players. Each sees only its own facts, at its own speed of learning. */
export const PLAYERS = {
  direction: [{ id: 'rider', name: 'Rider', job: 'Follows the trend', see: ['m5', 'm20', 'm60'], rate: 0.01 }, { id: 'returner', name: 'Returner', job: 'Expects a stretched price to come back', see: ['r1', 'r2', 'z', 'rsi'], rate: 0.01 }, { id: 'breaker', name: 'Breaker', job: 'Watches the edges of the range', see: ['p20', 'p60', 'body'], rate: 0.01 }, { id: 'crowd', name: 'Crowd', job: 'Reads the volume behind a move', see: ['push', 'flow', 'r1'], rate: 0.01 }, { id: 'clock', name: 'Clock', job: 'Knows the hours and days', see: CLOCK, rate: 0.01 }, { id: 'monk', name: 'Monk', job: 'Four facts and nothing else', see: ['r1', 'r2', 'r3', 'm20'], rate: 0.004 }, { id: 'scholar', name: 'Scholar', job: 'Sees everything, learns slowly', see: [...WAY, ...CLOCK, ...FORCE], rate: 0.003 }, { id: 'student', name: 'Student', job: 'Sees everything, learns fast', see: [...WAY, ...CLOCK, ...FORCE], rate: 0.03 }],
  size: [{ id: 'echo', name: 'Echo', job: 'Large moves follow large moves', see: ['a1', 'a2', 'wide'], rate: 0.01 }, { id: 'tide', name: 'Tide', job: 'Compares today with the calm of the past', see: ['calm', 'reach'], rate: 0.01 }, { id: 'clock', name: 'Clock', job: 'Knows the hours and days', see: CLOCK, rate: 0.01 }, { id: 'crowd', name: 'Crowd', job: 'Reads the volume', see: ['flow', 'reach'], rate: 0.01 }, { id: 'scholar', name: 'Scholar', job: 'Sees everything, learns slowly', see: [...FORCE, ...CLOCK], rate: 0.003 }, { id: 'student', name: 'Student', job: 'Sees everything, learns fast', see: [...FORCE, ...CLOCK], rate: 0.03 }],
};

/** One mind: a logistic regression that learns from each result, and forgets a little. */
function mind(keys, rate) {
  const w = new Float64Array(keys.length + 1);
  return { say(f) { let s = w[keys.length]; for (let k = 0; k < keys.length; k++) s += w[k] * f[keys[k]]; return clip(sig(s)); }, learn(f, p, y) { const e = rate * (y - p); for (let k = 0; k < keys.length; k++) w[k] += e * f[keys[k]] - rate * 0.002 * w[k]; w[keys.length] += e; } };
}
const loss = (p, y) => -Math.log(y ? p : 1 - p);

/** Plays the whole game over `bars`. The last answer is about the bar that has not come yet. */
export function game(bars, question = 'direction') {
  const f = facts(bars), team = PLAYERS[question].map((p) => ({ ...p, mind: mind(p.see, p.rate), weight: 1 })), rival = mind([...WAY, ...CLOCK, ...FORCE, 'white', 'sure', 'form'], 0.01), moves = [], size = [];
  let form = 0, white = 1500, black = 1500, up = 0, seen = 0, last = null, trust = 0;
  const usual = (i) => { const s = []; for (let j = i - 99; j <= i; j++) s.push(Math.abs(Math.log(bars[j].close / bars[j - 1].close))); s.sort((a, b) => a - b); return (s[49] + s[50]) / 2; };
  for (let i = WARM; i < bars.length; i++) {
    if (last) { // the market has moved: score, then learn
      const move = Math.log(bars[i].close / bars[i - 1].close), y = question === 'direction' ? +(move > 0) : +(Math.abs(move) > last.limit), flat = question === 'direction' && move === 0;
      if (!flat) {
        const right = +((last.p > 0.5) === !!y), won = (last.black - y) ** 2 - (last.p - y) ** 2, s = won > 1e-9 ? 1 : won < -1e-9 ? 0 : 0.5, expect = 1 / (1 + 10 ** ((black - white) / 400));
        white += 8 * (s - expect); black -= 8 * (s - expect);
        moves.push({ time: bars[i].time, p: last.p, black: last.black, y, right, base: +((last.base > 0.5) === !!y), players: last.all.map((p) => +((p > 0.5) === !!y)), white, rival: black });
        team.forEach((t, k) => { t.weight *= Math.exp(-0.5 * loss(last.all[k], y)); t.mind.learn(last.f, last.all[k], y); }); const sum = team.reduce((a, t) => a + t.weight, 0); team.forEach((t) => { t.weight = 0.99 * (t.weight / sum) + 0.01 / team.length; });
        const g = trust * (logit(clip(last.doubt)) * (last.first > 0.5 ? 1 : -1)); trust += 0.002 * (y - sig(logit(last.first) + g)) * logit(clip(last.doubt)) * (last.first > 0.5 ? 1 : -1); trust = Math.max(0, Math.min(1, trust));
        rival.learn(last.f, last.doubt, right); form = 0.9 * form + 0.1 * (right ? 1 : -1); up += y; seen++;
      }
    }
    const all = team.map((t) => t.mind.say(f[i])), sum = team.reduce((a, t) => a + t.weight, 0), first = clip(sig(team.reduce((a, t, k) => a + (t.weight / sum) * logit(all[k]), 0)));
    const g = { ...f[i], white: logit(first), sure: Math.abs(logit(first)), form }, doubt = rival.say(g), side = first > 0.5 ? 1 : -1, p = clip(sig(logit(first) + trust * logit(doubt) * side));
    last = { time: bars[i].time, p, first, doubt, black: first > 0.5 ? doubt : 1 - doubt, base: seen ? up / seen : 0.5, all, f: g, limit: question === 'size' ? usual(i) : 0 };
  }
  const total = team.reduce((a, t) => a + t.weight, 0);
  return { question, moves, white: Math.round(white), black: Math.round(black), next: last && { time: last.time, p: last.p, black: last.black, limit: last.limit, players: team.map((t, k) => ({ id: t.id, name: t.name, job: t.job, p: last.all[k], weight: t.weight / total })) } };
}

/** Share right over the last 10, 25, 50, 100 and all, beside always giving the usual answer. */
export function score(moves) {
  const part = (l, n) => { const k = l.reduce((a, m) => a + m.right, 0), b = l.reduce((a, m) => a + (m.base ?? 0), 0); return { last: n, count: l.length, right: l.length ? k / l.length : null, usual: l.length ? b / l.length : null, range: l.length ? wilson(k, l.length) : null }; };
  const sure = [...moves].sort((a, b) => Math.abs(b.p - 0.5) - Math.abs(a.p - 0.5)).slice(0, Math.floor(moves.length / 5));
  return { windows: [...WINDOWS.map((n) => part(moves.slice(-n), n)), part(moves, 'all')], sure: part(sure, 'sure') };
}
