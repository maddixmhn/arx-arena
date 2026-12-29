// Five-minute BTC bars. Only completed bars set the levels.
export function study(bars) {
  if (bars.length < 26) return null;
  const last = bars.at(-1), range = bars.slice(-25, -1);
  const low = Math.min(...range.map(b => b.low)), high = Math.max(...range.map(b => b.high));
  const level = last.close >= (low + high) / 2 ? high : low;
  const width = range.reduce((sum,b) => sum + b.high - b.low, 0) / range.length / 2;
  const point = (b, value = b.close) => ({ timestamp: b.time, value });
  const horizontal = value => [point(range[0],value), point(last,value)];
  // Most recent confirmed opposing pivots, with a neighbour on either side.
  const pivots = [];
  for (let i = range.length - 1; i > 0; i--) {
    const [a,b,c] = [range[i-1], range[i], range[i+1] || last];
    const peak = b.high > a.high && b.high > c.high;
    const trough = b.low < a.low && b.low < c.low;
    if (peak === trough || pivots[0]?.peak === peak) continue;
    pivots.unshift({peak, p:point(b, peak ? b.high : b.low)});
    if (pivots.length === 2) break;
  }
  const lines = {
    trend: [point(range[0]),point(last)],
    support: horizontal(low), resistance: horizontal(high),
    swing: pivots.length === 2 ? pivots.map(x => x.p) : null,
    zone: [point(range[12],level-width),point(last,level+width)]
  };
  const day = bars.find(b => b.time === Math.floor(last.time / 86400000)*86400000);
  const votes = range.concat(last).slice(1).map((b,i) => Math.sign(b.close-range[i].close));
  return { lines, votes, daily: day ? last.close/day.open-1 : null,
    broken: last.close > high ? 'resistance' : last.close < low ? 'support' : null,
    invalid: last.close >= range[0].close ? low : high, rising: last.close >= range[0].close };
}
