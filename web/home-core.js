// Rules of the home page, without a screen, so that they can be tested.

/** The markets shown first in the chart at the top, in this order. */
export const FEATURED = ['BTCUSDT', 'GC=F', '^GSPC', '^IXIC', 'EURUSD=X', 'IR:USD'];

/** The groups of the market table, in this order, with the names people look for. */
export const GROUPS = [['Indices', 'Indices'], ['Crypto', 'Crypto'], ['Metals', 'Metals and energy', 'Energy'], ['Currencies', 'Currencies'], ['Shares', 'Shares'], ['Iran', 'Tehran']];

/** Markets of one group of the table. The second name of a group is its label; more names are joined to it. */
export const inGroup = (markets, group) => {
  const g = GROUPS.find((x) => x[0] === group); if (!g) return [];
  const names = [g[0], ...g.slice(2)];
  return markets.filter((m) => names.includes(m.group));
};

/** Price now and its change since the last closed bar. The bar that is still moving counts as now. */
export function quote({ bars = [], moving = null } = {}) {
  const all = moving ? [...bars, moving] : bars;
  if (all.length < 2) return null;
  const price = all.at(-1).close, before = all.at(-2).close;
  return { price, change: before ? price / before - 1 : null, time: all.at(-1).time };
}

/** A price as people read it: fewer decimals for large numbers, more for small ones. */
export function money(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v), d = a >= 1000 ? 0 : a >= 10 ? 2 : a >= 1 ? 3 : 5;
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/** A change with its sign written out, because colour alone must not carry it. */
export function signed(x, digits = 2) {
  if (x == null || !Number.isFinite(x)) return '—';
  const p = (Math.abs(x) * 100).toFixed(digits);
  return (x > 0 ? '+' : x < 0 ? '−' : '') + p + '%';
}

/** The word a change is read as: rise, fall or flat. The page styles by this word, not by colour. */
export const direction = (x) => (x == null ? 'flat' : x > 0 ? 'rise' : x < 0 ? 'fall' : 'flat');

/** An SVG path of closes in a box of w × h. The highest close touches the top and the lowest the bottom. */
export function spark(closes, w = 100, h = 28) {
  const v = closes.filter(Number.isFinite);
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1, step = w / (v.length - 1);
  return v.map((c, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${(h - ((c - lo) / span) * h).toFixed(1)}`).join('');
}

/** Bars for the chart library: it wants `timestamp` where our API says `time`. */
export const forChart = ({ bars = [], moving = null } = {}) => (moving ? [...bars, moving] : bars).map((b) => ({ timestamp: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));

/** Only the fields of a fair-play alert that the page shows, and only when they make sense. */
const stamp = (t) => (typeof t === 'number' && Number.isFinite(t) ? t : Number.isFinite(Date.parse(t)) ? Date.parse(t) : null);

export function alerts(body) {
  const list = Array.isArray(body) ? body : Array.isArray(body?.alerts) ? body.alerts : Array.isArray(body?.items) ? body.items : [];
  return list.map((a) => ({ title: String(a.title ?? a.why ?? a.kind ?? '').slice(0, 200), source: String(a.from ?? a.source ?? '').slice(0, 80), link: /^https:\/\//.test(a.link ?? a.url ?? '') ? (a.link ?? a.url) : null, time: stamp(a.time ?? a.date) }))
    .filter((a) => a.title).slice(0, 6);
}

/** Where the search box sends you: the desk for a symbol it knows, otherwise the answer of `find`. */
export function route(text, markets) {
  const q = String(text || '').trim(); if (!q) return null;
  const hit = markets.find((m) => m.symbol.toLowerCase() === q.toLowerCase() || m.name.toLowerCase() === q.toLowerCase());
  return hit ? `/desk#${encodeURIComponent(hit.symbol)}/1d` : null;
}
