// Plays the Arena in real time: writes each forecast down before its bar has closed, and marks it when it has.
// node scripts/arena-record.mjs <folder>. The folder is the "record" branch; its commits prove when a forecast was made.
import fs from 'node:fs';
import path from 'node:path';
import { game, score } from '../engine/arena.mjs';
import { candles } from '../engine/data.mjs';

const HOUR = 36e5, SERIES = [...['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'].map((s) => [s, '1h', HOUR / 2]), ...['BTCUSDT', 'ETHUSDT', 'GC=F', 'EURUSD=X', '^GSPC', 'QQQ', 'NVDA', 'AAPL', 'IR:USD', 'IR:GOLD-18K'].map((s) => [s, '1d', 2 * HOUR])];
const DEPTH = { short: 1500, long: 5000 };

/** Settles what can be settled and adds what may still be asked. `late` is how far into the bar a forecast may still be written. */
export function advance(open, series, now) {
  const done = [], rest = [], { symbol, frame, late, bars, moving } = series, at = new Map(bars.map((b, i) => [b.time, i]));
  for (const f of open) {
    if (f.s !== symbol || f.f !== frame) { rest.push(f); continue; }
    const i = at.get(f.from); if (i == null || !bars[i + 1]) { if (i != null || f.from >= bars[0].time) rest.push(f); continue; }
    const move = Math.log(bars[i + 1].close / bars[i].close); if (f.q === 'direction' && move === 0) continue;
    const y = f.q === 'direction' ? +(move > 0) : +(Math.abs(move) > f.limit); done.push({ ...f, y, right: +((f.p > 0.5) === !!y), base: +((f.usual > 0.5) === !!y), done: now });
  }
  const last = bars.at(-1).time; if (moving && now - moving.time > late) return { open: rest, done };
  for (const q of ['direction', 'size']) for (const [d, n] of Object.entries(DEPTH)) {
    if (rest.some((f) => f.s === symbol && f.f === frame && f.q === q && f.d === d && f.from === last)) continue;
    const g = game(bars.slice(-n), q), up = g.moves.reduce((a, m) => a + m.y, 0) / g.moves.length; rest.push({ s: symbol, f: frame, q, d, from: last, p: +g.next.p.toFixed(4), black: +g.next.black.toFixed(4), usual: +up.toFixed(4), ...(q === 'size' && { limit: +g.next.limit.toPrecision(5) }), made: now });
  }
  return { open: rest, done };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] || 'record', file = path.join(dir, 'arena.json'); fs.mkdirSync(dir, { recursive: true });
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { started: Date.now(), open: [], done: [], count: 0 }; let { open } = old; const fresh = [];
  for (const [symbol, frame, late] of SERIES) try { const c = await candles(symbol, frame, { count: 5000 }), r = advance(open, { symbol, frame, late, bars: c.bars.slice(-5000), moving: c.moving }, Date.now()); open = r.open; fresh.push(...r.done); } catch (e) { console.error(symbol, frame, e.message); }
  if (fresh.length) fs.appendFileSync(path.join(dir, `${new Date().toISOString().slice(0, 7)}.jsonl`), fresh.map((x) => `${JSON.stringify(x)}\n`).join(''));
  const every = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort().flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l))), pick = (q, d, f) => score(every.filter((x) => x.q === q && x.d === d && (!f || x.f === f)));
  const table = Object.fromEntries(['direction', 'size'].flatMap((q) => Object.keys(DEPTH).flatMap((d) => ['', '1h', '1d'].map((f) => [`${q}/${d}/${f || 'all'}`, pick(q, d, f)]))));
  fs.writeFileSync(file, `${JSON.stringify({ started: old.started, updated: Date.now(), count: every.length, open, last: every.slice(-200), table })}\n`); console.log(open.length, 'open,', fresh.length, 'settled now,', every.length, 'in all');
}
