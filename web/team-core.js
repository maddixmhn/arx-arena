// The team that never stops. Each agent wakes by itself, does one job, writes a note, and sleeps. The page and the hourly job on GitHub both use this file.
// It keeps its state after a crash or a reload: what it knew, when it wakes next, and how often it was right.
const HOUR = 36e5, names = (l) => l.map((x) => `${x.name} ${x.action}`).join(', '), hour = (t) => new Date(t).toISOString().slice(11, 16);
export const TEAM = {
  scout: { name: 'Scout', every: 600, job: 'Looks at every market for a rule that has proven itself',
    async work(tool, m) { const s = await tool('scan', { frame: '1d' }), hot = s.rows.filter((r) => r.action === 'long' || r.action === 'short').map((r) => ({ name: r.market.name, action: r.action, entry: r.entry, stop: r.stop })), key = names(hot), fresh = m.key != null && key && key !== m.key; m.key = key; return { said: hot.length ? `${hot.length} proven: ${key}` : `${s.rows.length} markets, no proven signal`, facts: { hot }, ring: fresh ? key : null }; } },
  reader: { name: 'Reader', every: 600, job: 'Reads the news and the calendar, and warns before big events',
    async work(tool, m, _, now) { const [c, n] = await Promise.all([tool('calendar'), tool('news', { topic: 'markets' })]), big = c.events.filter((e) => e.impact === 'High' && e.time > now - 6e5 && e.time < now + 12 * HOUR).sort((a, b) => a.time - b.time)[0], close = big && big.time < now + HOUR, fresh = close && m.big !== big.time; if (close) m.big = big.time; return { said: big ? `${big.currency} ${big.title} at ${hour(big.time)} UTC` : n.items[0]?.title || 'Quiet', facts: { big: big ? { title: `${big.currency} ${big.title}`, time: big.time } : null }, ring: fresh ? `${big.currency} ${big.title} in ${Math.max(1, Math.round((big.time - now) / 6e4))} minutes` : null }; } },
  caller: { name: 'Caller', every: 900, job: 'Says where Bitcoin will be in an hour, then checks itself',
    async work(tool, m, _, now) {
      m.right ??= 0; m.count ??= 0; if (m.open) { const c = await tool('candles', { symbol: 'BTCUSDT', frame: '1h', count: 30 }), b = c.bars.find((x) => x.time === m.open.bar); if (b) { m.count++; m.right += +(b.close >= m.open.low && b.close <= m.open.high); m.open = null; } else if (now - m.open.bar > 25 * HOUR) m.open = null; }
      if (!m.open) { const f = await tool('forecast', { symbol: 'BTCUSDT', frame: '1h' }), r = f.steps[0].range; m.open = { bar: f.time + HOUR, low: r.low, high: r.high }; if (now >= f.time + 2 * HOUR) m.open = null; }
      const o = m.open; return { said: `${o ? `Bitcoin ${Math.round(o.low)} to ${Math.round(o.high)} at ${hour(o.bar + HOUR)} UTC` : 'Waiting for a new bar'}. Right ${m.right} of ${m.count}, 90% promised`, facts: { right: m.right, count: m.count } };
    } },
  judge: { name: 'Judge', every: 300, job: 'Hears the others and says what to do now',
    async work(_, m, notes, now) {
      const old = ['scout', 'reader'].filter((k) => !(notes[k]?.at > now - 3 * HOUR)); if (old.length) return { said: `Waiting for ${old.map((k) => TEAM[k].name).join(' and ')}` };
      const big = notes.reader.facts.big, hot = notes.scout.facts.hot, c = notes.caller?.facts, doubt = c?.count >= 20 && c.right / c.count < 0.75, said = big && big.time > now - 6e5 && big.time < now + HOUR ? `Stay out. ${big.title} at ${hour(big.time)} UTC` : hot.length ? `Look at ${names(hot.slice(0, 3))}. Risk 1% at most${doubt ? ', and half of that: forecasts are missing lately' : ''}` : 'No trade. Nothing here has earned your risk', ring = m.said && m.said !== said ? said : null; m.said = said; return { said, ring };
    } },
};
/** An agent of the user: a goal, how often it wakes, and how many times a day it may think. */
export function hire({ name, goal, every = 30, budget = 24 }) { goal = String(goal || '').trim().slice(0, 600); if (goal.length < 6) throw new Error('Give the agent a goal'); return { id: `a${Date.now().toString(36)}`, name: String(name || '').trim().slice(0, 30) || goal.split(/\s+/).slice(0, 3).join(' '), goal, every: Math.min(1440, Math.max(5, +every || 30)) * 60, budget: Math.min(500, Math.max(1, Math.round(+budget) || 24)), on: true }; }
/** Wakes everybody whose time has come: first those who look, together, then the judge and the agents of the user, who hear them. think(agent, notes, last) runs an agent of the user. */
export async function beat(state, { tool, now = Date.now(), own = [], think, off = [], heard }) {
  const s = { notes: {}, memory: {}, next: {}, fails: {}, log: [], ...state }, rings = [], day = new Date(now).toISOString().slice(0, 10);
  const jobs = [...Object.entries(TEAM).filter(([k]) => !off.includes(k)).map(([k, a]) => ({ id: k, ...a })), ...own.filter((a) => a.on !== false).map((a) => ({ ...a, work: async (_, m) => { if (m.day !== day) { m.day = day; m.used = 0; } if (m.used >= a.budget) return { said: `Budget of ${a.budget} a day is used. Back tomorrow` }; m.used++; const said = String(await think(a, s.notes, m.last)).slice(0, 700), ring = /^\s*RING:/i.test(said), text = said.replace(/^\s*RING:\s*/i, ''); m.last = text; return { said: text, ring: ring ? text : null }; } }))];
  const wake = async (a) => {
    if ((s.next[a.id] || 0) > now) return; const m = (s.memory[a.id] ??= {});
    try { const r = await a.work(tool, m, s.notes, now), changed = s.notes[a.id]?.said !== r.said; s.notes[a.id] = { at: now, said: r.said, facts: r.facts }; s.fails[a.id] = 0; s.next[a.id] = now + a.every * 1000; if (changed) s.log = [{ at: now, id: a.id, name: a.name, said: r.said }, ...s.log].slice(0, 60); if (r.ring) rings.push({ name: a.name, text: r.ring }); }
    catch (e) { const f = (s.fails[a.id] = (s.fails[a.id] || 0) + 1); s.next[a.id] = now + Math.min(a.every, 30 * 2 ** f) * 1000; s.notes[a.id] = { ...s.notes[a.id], trouble: String(e.message).slice(0, 160) }; }
    heard?.(s);
  };
  await Promise.all(jobs.filter((a) => TEAM[a.id] && a.id !== 'judge').map(wake)); for (const a of jobs) if (!TEAM[a.id] || a.id === 'judge') await wake(a);
  return { state: s, rings };
}
