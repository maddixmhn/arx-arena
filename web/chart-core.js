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
