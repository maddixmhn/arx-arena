// Adds the results of new days to history/openings.json, so that the record outlives the 59 days the source keeps.
import fs from 'node:fs';
import { candles } from '../engine/data.mjs';
import { openings } from '../engine/session.mjs';
import { OPENING } from '../services/today.mjs';

const file = new URL('../history/openings.json', import.meta.url), old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}, out = {};
for (const m of OPENING) {
  const { bars } = await candles(m.symbol, '5m', { count: 20000 }), days = new Map(openings(bars, m.cost).filter((d) => !d.open).map(({ date, side, r }) => [date, { date, side, ...(r != null && { r: +r.toFixed(4) }) }]));
  for (const d of old[m.symbol] || []) days.set(d.date, d); // a result once written is never changed
  out[m.symbol] = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)); console.log(m.symbol, out[m.symbol].length, 'days');
}
fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
