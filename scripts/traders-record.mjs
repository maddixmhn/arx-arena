// Once a day: reads every public account of Hyperliquid and answers one question: do winners keep winning?
// node scripts/traders-record.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';
import { look } from '../web/trader-core.js';

const HOUR = 36e5, WEEK = 7 * 24 * HOUR, num = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v)])), median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
/** Ranks accounts by what they earned before a period, then looks at the period itself. */
export function keep(rows, before, period, n = 100) {
  const live = rows.filter((r) => r[period].vlm > 0), top = [...live].sort((a, b) => b[before].pnl - b[period].pnl - (a[before].pnl - a[period].pnl)).slice(0, n), part = (l) => ({ count: l.length, won: l.filter((r) => r[period].pnl > 0).length / l.length, middle: median(l.map((r) => r[period].roi)) });
  return { top: part(top), all: part(live) };
}
/** Groups chosen before their result: marked a week later against what everyone did. */
export function follow(groups, rows, now) {
  const by = new Map(rows.map((r) => [r.id, r])), open = [], done = [...groups.done];
  for (const g of groups.open) { if (now - g.made < WEEK) { open.push(g); continue; } const part = (l) => { const k = l.filter(([id]) => by.has(id)); return { count: k.length, won: k.filter(([id, p]) => by.get(id).allTime.pnl > p).length / (k.length || 1), gone: l.length - k.length }; }; done.push({ made: g.made, done: now, long: part(g.long), stars: part(g.stars), all: part(g.all) }); }
  if (!open.length || now - open.at(-1).made >= WEEK - HOUR) { const live = rows.filter((r) => r.week.vlm > 0), snap = (l) => l.map((r) => [r.id, Math.round(r.allTime.pnl)]), step = Math.max(1, Math.floor(live.length / 500)); open.push({ made: now, long: snap([...live].sort((a, b) => b.allTime.pnl - b.month.pnl - (a.allTime.pnl - a.month.pnl)).slice(0, 100)), stars: snap([...live].sort((a, b) => b.month.pnl - a.month.pnl).slice(0, 100)), all: snap(live.filter((_, i) => i % step === 0)) }); }
  return { open, done };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = path.join(process.argv[2] || 'record', 'traders.json'), old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { groups: { open: [], done: [] } }, now = Date.now();
  if (now - (old.updated || 0) < 20 * HOUR && !process.argv.includes('--now')) { console.log('Read less than a day ago'); process.exit(0); }
  const r = await fetch('https://stats-data.hyperliquid.xyz/Mainnet/leaderboard', { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error(`Leaderboard: ${r.status}`);
  const rows = (await r.json()).leaderboardRows.map((x) => ({ id: x.ethAddress, name: x.displayName, value: Number(x.accountValue), ...Object.fromEntries(x.windowPerformances.map(([k, v]) => [k, num(v)])) }));
  const best = rows.filter((x) => x.week.vlm > 0).sort((a, b) => b.allTime.pnl - b.month.pnl - (a.allTime.pnl - a.month.pnl)).slice(0, 40), traders = [];
  for (let i = 0; i < best.length; i += 5) traders.push(...(await Promise.all(best.slice(i, i + 5).map(async (x) => { try { const l = await look(x.id); return { id: x.id, name: x.name, value: Math.round(x.value), month: Math.round(x.month.pnl), ...l, holds: l.holds.slice(0, 8) }; } catch { return null; } }))).filter(Boolean));
  const coins = {}; for (const t of traders) for (const h of t.holds) { const c = (coins[h.coin] ??= { long: 0, short: 0, traders: 0 }); c[h.side] += h.value; c.traders++; }
  const out = { updated: now, accounts: rows.length, winners: { month: rows.filter((x) => x.month.vlm > 0 && x.month.pnl > 0).length / rows.filter((x) => x.month.vlm > 0).length, ever: rows.filter((x) => x.allTime.pnl > 0).length / rows.length }, long: keep(rows, 'allTime', 'month'), stars: keep(rows, 'month', 'week'), groups: follow(old.groups, rows, now), coins: Object.entries(coins).map(([coin, c]) => ({ coin, ...c })).sort((a, b) => b.long + b.short - a.long - a.short).slice(0, 12), traders };
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(out)}\n`); console.log(rows.length, 'accounts,', traders.length, 'judged,', JSON.stringify(out.long), JSON.stringify(out.stars), Object.entries(Object.groupBy(traders, (t) => t.verdict)).map(([k, v]) => `${k} ${v.length}`).join(', '));
}
