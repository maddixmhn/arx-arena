// All prices use the same currency. Fee is a percentage on each side.
const positive = n => Number.isFinite(n) && n > 0;
const requireValue = (ok, reason = 'invalid') => { if (!ok) throw Error(reason); };
const direction = t => t.side === 'long' ? 1 : -1;

export function pnl(t, price) {
  requireValue(positive(price));
  return t.size * (direction(t) * (price - t.entry) - (price + t.entry) * t.fee / 100);
}

export function touched(t, price) {
  requireValue(positive(price));
  if (direction(t) * (price - t.stop) <= 0) return 'stop';
  return t.target != null && direction(t) * (price - t.target) >= 0 ? 'target' : null;
}

function levels({ side, entry, stop, target = null, fee = 0 }) {
  requireValue(['long', 'short'].includes(side) && positive(entry) && positive(stop));
  requireValue(Number.isFinite(fee) && fee >= 0 && fee <= 5, 'fee');
  const unit = { side, entry, stop, target, fee, size: 1 };
  requireValue(touched(unit, entry) !== 'stop', side);
  if (target !== null) requireValue(pnl(unit, target) > 0, 'target');
  return unit;
}

export function plan(input) {
  const unit = levels(input), { equity, risk } = input;
  requireValue(positive(equity) && positive(risk) && risk <= 5, 'risk');
  const budget = equity * risk / 100, size = budget / -pnl(unit, unit.stop);
  const notional = size * unit.entry;
  requireValue(positive(size) && positive(notional));
  const reward = unit.target === null ? null : size * pnl(unit, unit.target);
  return { ...unit, size, budget, notional, leverage: notional / equity, reward,
    breakeven: reward === null ? null : 100 * budget / (budget + reward) };
}

const time = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
const text = (s, max) => typeof s === 'string' ? s.slice(0, max) : '';
export function trade(row) {
  const { t, side, exit, closed } = row;
  requireValue(time(t) && ['long', 'short'].includes(side) && typeof row.market === 'string');
  const base = { t, side, market: text(row.market, 40), why: text(row.why, 600), tag: text(row.tag, 60) };
  if (!Object.hasOwn(row, 'entry')) {
    requireValue(Number.isFinite(row.r) && Math.abs(row.r) <= 1e12);
    return { ...base, r: row.r };
  }
  requireValue(base.market.trim() && positive(row.size));
  const item = { ...base, ...levels(row), size: row.size };
  const budget = -pnl(item, item.stop);
  requireValue(positive(budget));
  if (exit == null && closed == null) return item;
  requireValue(time(closed) && closed >= t);
  const net = pnl(item, exit), r = net / budget;
  requireValue(Number.isFinite(net) && Number.isFinite(r));
  return { ...item, exit, closed, net, r };
}

export function stats(rows, weekday = t => new Date(t).getDay()) {
  const done = rows.filter(t => Number.isFinite(t.r)).sort((a,b) => (a.closed ?? a.t) - (b.closed ?? b.t));
  const groups = { tag: new Map(), market: new Map(), weekday: new Map() };
  let total = 0, peak = 0, dd = 0, wins = 0;
  for (const row of done) {
    total += row.r;
    peak = Math.max(peak, total);
    dd = Math.max(dd, peak - total);
    if (row.r > 0) wins++;
    for (const [key, map] of Object.entries(groups)) {
      const label = key === 'weekday' ? weekday(row.closed ?? row.t) : row[key] || '—';
      const group = map.get(label) ?? { n: 0, total: 0 };
      group.n++;
      group.total += row.r;
      map.set(label, group);
    }
  }
  return { n: done.length, wins, total, dd, groups };
}

export function readBackup(raw) {
  const backup = JSON.parse(raw);
  requireValue(backup?.app === 'ARX-Arena' && Array.isArray(backup.trades) && backup.trades.length <= 5000);
  return backup.trades.map(trade);
}

export function toCSV(rows) {
  const fields = 't,market,side,entry,stop,target,size,fee,why,tag,exit,closed,net,r'.split(',');
  function cell(row, key) {
    const value = row[key];
    if (value == null) return '';
    if (key === 't' || key === 'closed') return new Date(value).toISOString();
    if (typeof value === 'number') return String(value);
    const safe = value.replace(/^\s*[=+@-]/, "'$&");
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  return [fields.join(','), ...rows.map(row => fields.map(key => cell(row, key)).join(','))].join('\r\n');
}
