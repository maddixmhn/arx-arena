// Judges a real trading account from its public history. The page and the daily job both use this file.
export const FOLLOW = 6.5, DAY = 864e5; // what a follower pays for each side of a trade, in hundredths of a percent: fee 4.5, late price 2
export const VERDICTS = {
  real: ['Real record', 'Profit in most months, over a long time, not from one hit.'], uneven: ['Uneven', 'It earned, but most months lost.'], lucky: ['One hit', 'Most of the profit came in a single month.'], back: ['Gave it back', 'It lost more than half of its best profit again.'],
  fast: ['Cannot be followed', 'It earns so little on each trade that a follower would pay more in costs.'], young: ['Too young', 'Less than half a year of history.'], losing: ['Losing', 'It has lost money in all.'],
};
/** history: [[time, profit so far]], volume: all trades in dollars. */
export function judge(history, volume) {
  const h = history.map(([t, p]) => [Number(t), Number(p)]).filter(([t, p]) => Number.isFinite(t) && Number.isFinite(p)); if (h.length < 2) return null;
  const t0 = h[0][0], t1 = h.at(-1)[0], base = h[0][1], profit = h.at(-1)[1] - base, days = (t1 - t0) / DAY, at = (t) => { let i = 1; while (i < h.length - 1 && h[i][0] < t) i++; const [a, x] = h[i - 1], [b, y] = h[i]; return x + ((y - x) * Math.min(1, Math.max(0, (t - a) / (b - a || 1)))); }, months = [];
  for (let t = t1; t - 30 * DAY >= t0 - DAY; t -= 30 * DAY) months.unshift(at(t) - at(t - 30 * DAY)); const gains = months.filter((m) => m > 0);
  let peak = 0, fall = 0; for (const [, p] of h) { peak = Math.max(peak, p - base); fall = Math.max(fall, peak - (p - base)); }
  const good = months.length ? gains.length / months.length : null, best = profit > 0 && gains.length ? Math.max(...gains) / profit : null, back = peak > 0 ? fall / peak : null, edge = volume > 0 ? (1e4 * profit) / volume : null;
  const verdict = profit <= 0 ? 'losing' : days < 180 ? 'young' : edge != null && edge < FOLLOW ? 'fast' : best > 0.6 ? 'lucky' : back > 0.5 ? 'back' : good >= 0.55 ? 'real' : 'uneven';
  return { profit, days: Math.round(days), months: months.length, good, best, back, edge, verdict };
}
export const DRAWN = 40;
export const info = async (body) => { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`The exchange answered ${r.status}`); return r.json(); };
export async function look(user) {
  const [p, s] = await Promise.all([info({ type: 'portfolio', user }), info({ type: 'clearinghouseState', user })]), all = Object.fromEntries(p).allTime, step = Math.max(1, Math.floor(all.pnlHistory.length / DRAWN));
  return { ...judge(all.pnlHistory, Number(all.vlm)), line: all.pnlHistory.filter((_, i, l) => i % step === 0 || i === l.length - 1).map(([t, v]) => [t, Math.round(v)]), holds: s.assetPositions.map(({ position: x }) => ({ coin: x.coin, side: Number(x.szi) > 0 ? 'long' : 'short', value: Math.round(Number(x.positionValue)), profit: Math.round(Number(x.unrealizedPnl)) })).sort((a, b) => b.value - a.value) };
}
