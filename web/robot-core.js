// What a robot checks. The page and the server runner (robots.mjs) both use this file.
export const KINDS = {
  opening: { every: 15, about: () => 'Leads you through the ten-minute trade: ready, enter, close' },
  price: { every: 60, about: (r) => `Rings when ${r.name2 || r.symbol} is ${r.above ? 'above' : 'below'} ${r.level}` },
  signal: { every: 300, about: () => 'Rings when a proven signal appears in any market' },
  news: { every: 300, about: (r) => `Rings when a headline has "${r.word}"` },
};
/** Returns { said, ring } or null. `memory` belongs to the robot and holds what it already told. */
export async function check(r, tool, memory) {
  if (r.kind === 'price') {
    const c = await tool('candles', { symbol: r.symbol, frame: '1d', count: 2 }), p = (c.moving || c.bars.at(-1)).close, hit = r.above ? p > r.level : p < r.level, first = hit && !memory.hit; memory.hit = hit;
    return { said: `${c.market.name} is ${p}`, ring: first && `${c.market.name} is ${p}, ${r.above ? 'above' : 'below'} ${r.level}` };
  }
  if (r.kind === 'signal') {
    const s = await tool('scan', { frame: '1d' }), now = s.rows.filter((x) => x.action === 'long' || x.action === 'short'), key = now.map((x) => x.market.symbol + x.action), fresh = now.filter((x) => memory.key && !memory.key.includes(x.market.symbol + x.action)); memory.key = key;
    return { said: now.length ? now.map((x) => `${x.market.name} ${x.action}`).join(', ') : 'No proven signal now', ring: fresh.length ? fresh.map((x) => `${x.market.name}: ${x.action}, entry ${x.entry}, stop ${x.stop}`).join('\n') : null };
  }
  if (r.kind === 'news') {
    const lists = await Promise.allSettled(['markets', 'crypto', 'economy', 'iran'].map((topic) => tool('news', { topic }))), hits = lists.flatMap((l) => l.value?.items || []).filter((n) => n.title.toLowerCase().includes(r.word.toLowerCase())), fresh = hits.filter((n) => memory.seen && !memory.seen.includes(n.link)); memory.seen = hits.map((n) => n.link).slice(0, 200);
    return { said: hits[0]?.title || 'Nothing yet', ring: fresh.length ? fresh.slice(0, 3).map((n) => `${n.title}\n${n.link}`).join('\n\n') : null };
  }
  const d = await tool('today'), m = d.rows[0], n = m.now, key = `${d.open}:${m.symbol}:${n.step}`, soon = d.open - d.time < 120000 && d.open > d.time, was = memory.key; memory.key = key;
  if (soon && memory.soon !== d.open) { memory.soon = d.open; return { said: 'Two minutes to the opening', ring: 'New York opens in two minutes. Open your chart, do not enter yet.' }; }
  const say = { armed: `${m.name}: long above ${n.high}, short below ${n.low}`, trade: `${m.name}: go ${n.side}. Entry ${n.entry}, stop ${n.stop}, close within ten minutes`, done: `${m.name}: close. ${n.why}` }[n.step];
  return { said: say || `Waiting for the opening`, ring: was && was !== key ? say : null };
}
