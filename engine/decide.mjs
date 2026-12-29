// The answer to "long, short or nothing", with the past that supports it.
import { PLAN, play, prove, summary } from './evidence.mjs';
import { range, strategies } from './strategies.mjs';

const FRESH = 3; // a signal is acted on for this many bars

export function decide(bars, { cost = 0.001, account = 10000, riskShare = 0.01, plan = PLAN } = {}) {
  if (bars.length < 300) return { action: 'no trade', why: `Only ${bars.length} bars of history, 300 needed`, ideas: [] };
  const atr = range(bars), last = bars.length - 1, tried = strategies.length * 2;
  const always = bars.map(() => 1);
  const base = { 1: summary(play(bars, always, 1, { cost, atr, plan })).averageR, '-1': summary(play(bars, always.map(() => -1), -1, { cost, atr, plan })).averageR };
  const ideas = strategies.flatMap((s) => {
    const signals = s.run(bars);
    return [1, -1].map((dir) => {
      let age = null;
      for (let k = 0; k < FRESH; k++) if (signals[last - k]) { if (signals[last - k] === dir) age = k; break; }
      return { strategy: s.id, name: s.name, kind: s.kind, direction: dir === 1 ? 'long' : 'short', dir, age, ...prove(play(bars, signals, dir, { cost, atr, plan }), tried, base[dir]) };
    });
  });
  const live = ideas.filter((i) => i.age != null), best = live.filter((i) => i.proven).sort((a, b) => b.all.averageR - a.all.averageR);
  const facts = { price: bars[last].close, time: bars[last].time, bars: bars.length, ideas };
  if (!best.length) {
    return { ...facts, action: 'no trade', why: live.length
      ? `${live.length} signal${live.length > 1 ? 's' : ''} now, none proven by its own past` : 'No strategy gives a signal now' };
  }
  if (best.some((i) => i.dir !== best[0].dir)) return { ...facts, action: 'no trade', why: 'Proven signals disagree: one says long, another short' };
  const pick = best[0], price = bars[last].close, risk = plan.stop * atr[last], amount = account * riskShare;
  return {
    ...facts, action: pick.direction, strategy: pick.strategy, name: pick.name,
    entry: price, stop: price - pick.dir * risk, target: price + pick.dir * plan.target * atr[last], maxBars: plan.bars,
    chance: pick.all.winRate, chanceRange: pick.all.winRange, averageR: pick.all.averageR, pastTrades: pick.all.trades,
    size: amount / risk, atRisk: amount, agree: best.map((i) => i.name),
    why: `${pick.name} won ${Math.round(pick.all.winRate * 100)}% of ${pick.all.trades} past trades and kept its gain in the newest 30%`,
  };
}
