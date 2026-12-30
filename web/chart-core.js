// Rules of the chart tools, without a screen, so that they can be tested.

/** Drawings as they are kept: by time, or by bars after the newest one when they reach into the future. */
export const pack = (points, times) => points.map((p) => (p.timestamp != null ? { t: p.timestamp, v: p.value } : { t: times.at(-1), ahead: p.dataIndex - (times.length - 1), v: p.value }));
export const unpack = (points, times) => points.map((p) => {
  if (!p.ahead) return { timestamp: p.t, value: p.v };
  let i = times.length - 1; while (i > 0 && times[i] > p.t) i--;
  return { dataIndex: i + p.ahead, value: p.v };
});

/** What the structure engine knew at one moment. In a replay nothing later may show. */
export function known(events, now) {
  const seen = events.filter((e) => e.time <= now);
  return { lines: seen.filter((e) => ['break', 'turn', 'sweep'].includes(e.kind)).slice(-8), zones: seen.filter((e) => ['gap', 'block'].includes(e.kind) && !(e.filled <= now)).slice(-6) };
}

/** Practice trades on the past. A trade fills at the close on screen; `cost` is taken once per trade. */
export function practice(cost = 0.001) {
  let open = null; const done = [];
  const now = (price) => (open ? open.side * (price / open.price - 1) - cost : 0);
  return {
    trade(side, price) { if (open) this.close(price); open = { side, price }; },
    close(price) { if (open) { done.push(now(price)); open = null; } },
    state: (price) => ({ side: open?.side ?? 0, now: now(price), count: done.length, won: done.filter((x) => x > 0).length, total: done.reduce((a, x) => a * (1 + x), 1) - 1 }),
  };
}

/** Another market on this chart: both start at the same point, the first bar in view that has a price of the other one. */
export function versus(mine, other, from = 0) {
  let j = -1, base = null;
  return mine.map((b, i) => {
    while (j + 1 < other.length && other[j + 1].time <= b.timestamp) j++;
    if (j < 0) return {};
    if (!base || i <= from) base = { mine: b.close, other: other[j].close };
    const change = other[j].close / base.other - 1; return { v: base.mine * (1 + change), change };
  });
}

/** A drawn line as an alert: its value at the newest bar, its step for each bar, and how many bars it still has. */
export function lineAlert(name, points, times) {
  const last = times.length - 1, from = times[last];
  if (['horizontalStraightLine', 'priceLine'].includes(name)) return { from, value: points[0].value, slope: 0, until: null };
  if (!['segment', 'rayLine', 'straightLine'].includes(name) || points.length < 2) return null;
  const at = (p) => { if (p.timestamp == null) return p.dataIndex; let i = last; while (i > 0 && times[i] > p.timestamp) i--; return i; };
  const [a, b] = points, i = at(a), k = at(b); if (i === k) return null;
  const slope = (b.value - a.value) / (k - i), until = name === 'segment' ? Math.max(i, k) - last : name === 'rayLine' && k < i ? i - last : null;
  return until !== null && until <= 0 ? null : { from, value: a.value + slope * (last - i), slope, until };
}

/** Places of 2 to 8 charts on a desk of 24 columns: [x, y, width, height]. */
export function places(n) {
  if (n === 3) return [[0, 0, 15, 16], [15, 0, 9, 8], [15, 8, 9, 8]];
  const row = { 2: 2, 4: 2, 6: 3, 8: 4 }[n], w = 24 / row, h = n === 2 ? 15 : 8;
  return Array.from({ length: n }, (_, i) => [(i % row) * w, Math.floor(i / row) * h, w, h]);
}
