import { FEATURED, GROUPS, alerts, direction, forChart, inGroup, money, quote, route, signed, spark } from './home-core.js';

const $ = (id) => document.getElementById(id), el = (tag, props = {}, ...kids) => append(Object.assign(document.createElement(tag), props), kids);
function append(node, kids) { for (const k of kids.flat()) if (k != null) node.append(k); return node; }
const get = async (path) => { const r = await fetch(path); if (!r.ok) throw new Error(r.status); return r.json(); };
const chg = (x) => el('span', { className: `chg ${direction(x)}`, textContent: signed(x) });

// Dark or light, as the visitor chose last time or as the system prefers.
const root = document.documentElement, saved = localStorage.getItem('arx.home.theme');
root.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
$('theme').onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('arx.home.theme', root.dataset.theme); paint(); };
$('host').textContent = location.origin;

// The list of markets the server knows, and one daily history for each, read once and shared.
const { markets = [] } = await get('/api/markets').catch(() => ({}));
const daily = new Map();
const history = (symbol) => { if (!daily.has(symbol)) daily.set(symbol, get(`/api/candles?symbol=${encodeURIComponent(symbol)}&frame=1d&count=40`).catch(() => null)); return daily.get(symbol); };

// Search: a listed market opens in the desk; anything else goes through `find`.
addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); $('q').focus(); } });
$('search').onsubmit = async (e) => {
  e.preventDefault(); const text = $('q').value;
  let to = route(text, markets);
  if (!to && text.trim()) { const f = await get(`/api/find?text=${encodeURIComponent(text.trim())}`).catch(() => null); const hit = f?.found?.[0]; if (hit?.symbol) to = `/desk#${encodeURIComponent(hit.symbol)}/1d`; }
  if (to) location.href = to; else { $('q').value = ''; $('q').placeholder = 'Nothing found. Try a name or a ticker.'; }
};

// The tape: every market but Tehran, twice in a row so that it can loop.
const tapeMarkets = markets.filter((m) => m.group !== 'Iran');
const tapeCells = tapeMarkets.map((m) => { const price = el('span', { className: 'num', textContent: '—' }), change = el('span', { className: 'chg' }); return { m, price, change, node: el('a', { href: `/desk#${encodeURIComponent(m.symbol)}/1d` }, el('b', { textContent: m.name }), price, change) }; });
$('tape-row').append(...tapeCells.map((c) => c.node), ...tapeCells.map((c) => c.node.cloneNode(true)));
$('tape').setAttribute('aria-hidden', tapeCells.length ? 'false' : 'true');

// The chart at the top.
let chart = null, symbol = FEATURED[0], frame = '1d';
const featured = FEATURED.map((s) => markets.find((m) => m.symbol === s)).filter(Boolean);
for (const m of featured) $('featured').append(el('button', { type: 'button', textContent: m.name, onclick: () => { symbol = m.symbol; stage(); } }));
for (const b of $('frames').querySelectorAll('button')) b.onclick = () => { frame = b.dataset.frame; stage(); };
function paint() {
  if (!chart) return; const dark = root.dataset.theme === 'dark', ink = dark ? '#a3a3a3' : '#636363', line = dark ? '#242424' : '#eeeeee';
  const axis = { tickText: { color: ink }, axisLine: { show: false }, tickLine: { show: false } };
  chart.setStyles({ grid: { horizontal: { color: line }, vertical: { show: false } }, candle: { tooltip: { showRule: 'follow_cross' } }, xAxis: axis, yAxis: axis });
}
async function stage() {
  const m = markets.find((x) => x.symbol === symbol); if (!m) return;
  for (const b of $('featured').children) b.setAttribute('aria-pressed', String(b.textContent === m.name));
  for (const b of $('frames').children) b.setAttribute('aria-pressed', String(b.dataset.frame === frame));
  $('stage-name').textContent = m.name; $('stage-open').href = `/desk#${encodeURIComponent(m.symbol)}/${frame}`;
  $('chart-wait').hidden = false; $('chart-wait').textContent = 'Reading the market…';
  const asked = symbol + frame;
  const data = await get(`/api/candles?symbol=${encodeURIComponent(m.symbol)}&frame=${frame}&count=300`).catch(() => null);
  if (asked !== symbol + frame) return;
  if (!data?.bars?.length) { $('chart-wait').textContent = m.group === 'Iran' && frame !== '1d' ? 'Tehran has one bar a day. Choose 1D.' : 'The price source did not answer. Try again in a minute.'; chart?.clearData(); return; }
  const q = quote(data); $('stage-price').textContent = money(q?.price); $('stage-change').replaceChildren(chg(q?.change));
  if (!chart && window.klinecharts) { chart = window.klinecharts.init($('chart')); chart.setTimezone('UTC'); chart.createIndicator('VOL'); paint(); addEventListener('resize', () => chart.resize()); }
  if (!chart) { $('chart-wait').textContent = 'The chart could not start.'; return; }
  $('chart-wait').hidden = true; chart.applyNewData(forChart(data));
}
if (featured.length) stage();
else $('chart-wait').textContent = 'The price sources did not answer. Open the desk to try again.';

// The board: one group at a time, with price, day, 30 days and the signal of the daily scan.
const scan = get('/api/scan?frame=1d').catch(() => null);
let group = GROUPS[0][0];
for (const [id, label] of GROUPS) $('groups').append(el('button', { type: 'button', textContent: label, onclick: () => { group = id; board(); } }));
async function board() {
  for (const b of $('groups').children) b.setAttribute('aria-pressed', String(b.textContent === GROUPS.find((g) => g[0] === group)[1]));
  const list = inGroup(markets, group), signals = (await scan)?.rows ?? [];
  if (!list.length) { $('board').replaceChildren(el('tr', {}, el('td', { colSpan: 5, className: 'dim', textContent: 'The price sources did not answer.' }))); return; }
  $('board').replaceChildren(...list.map((m) => {
    const price = el('td', { className: 'r num', textContent: '—' }), day = el('td', { className: 'r' }), line = el('td', { className: 'r hide-s' }), s = signals.find((r) => r.market?.symbol === m.symbol);
    const tag = el('span', { className: `tag ${s?.action === 'long' || s?.action === 'short' ? s.action : ''}`, textContent: s && s.action !== 'no data' ? s.action : '—' });
    history(m.symbol).then((h) => {
      const q = quote(h ?? {}); if (!q) { price.textContent = 'late'; return; }
      price.textContent = money(q.price) + (m.unit ? ` ${m.unit}` : ''); day.replaceChildren(chg(q.change));
      const closes = [...(h.bars ?? []), ...(h.moving ? [h.moving] : [])].slice(-30).map((b) => b.close), d = spark(closes);
      if (d) line.innerHTML = `<svg viewBox="0 0 100 28" class="${direction(closes.at(-1) - closes[0])}" aria-label="${signed(closes.at(-1) / closes[0] - 1)} in 30 days"><path d="${d}"/></svg>`;
    });
    return el('tr', {}, el('td', {}, el('a', { href: `/desk#${encodeURIComponent(m.symbol)}/1d` }, el('b', { textContent: m.name }), el('small', { textContent: m.symbol }))), price, day, line, el('td', { className: 'r hide-s' }, tag));
  }));
}
board();

// Prices on the tape, after the board has asked for its own group.
for (const c of tapeCells) history(c.m.symbol).then((h) => { const q = quote(h ?? {}); if (!q) return; const copies = $('tape-row').querySelectorAll(`a[href="${c.node.getAttribute('href')}"]`); for (const a of copies) { a.children[1].textContent = money(q.price); a.children[2].replaceWith(chg(q.change)); } });

// Right now: markets with a trade first, as before.
scan.then((r) => {
  const body = document.querySelector('#live tbody'), rows = (r?.rows ?? []).filter((x) => x.action !== 'no data').slice(0, 7);
  if (!rows.length) { body.rows[0].cells[0].textContent = 'The price sources did not answer. Open the desk to try again.'; return; }
  body.replaceChildren(...rows.map((x) => { const tr = document.createElement('tr'); tr.insertCell().append(el('a', { href: `/desk#${encodeURIComponent(x.market.symbol)}/1d`, textContent: x.market.name }), el('small', { textContent: x.why })); tr.insertCell().append(el('span', { className: `tag ${x.action}`, textContent: x.action })); return tr; }));
});

// The fair-play watch reads /api/intel (hacks, scams, enforcement). Until the server has it, the section explains what comes.
get('/api/intel?days=30').then((body) => { const list = alerts(body); if (list.length) $('fair-list').replaceChildren(...list.map((a) => el('li', {}, a.link ? el('a', { href: a.link, rel: 'noopener', target: '_blank', textContent: a.title }) : a.title, el('small', { textContent: [a.source, a.time && new Date(a.time).toUTCString().slice(5, 22)].filter(Boolean).join(' · ') }))), el('li', {}, el('a', { href: '/fair', textContent: 'Check one market for whale games' }))); }).catch(() => {});

// News and the week's calendar.
const when = (t) => new Date(t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
get('/api/news?topic=markets').then((r) => { const items = (r.items ?? []).slice(0, 6); if (items.length) $('news').replaceChildren(...items.map((n) => el('li', {}, el('a', { href: n.link, rel: 'noopener', target: '_blank', textContent: n.title }), el('small', { textContent: [n.source, n.time && when(n.time)].filter(Boolean).join(' · ') })))); }).catch(() => { $('news').replaceChildren(el('li', { className: 'dim', textContent: 'No news source answered.' })); });
get('/api/calendar').then((r) => { const now = Date.now(), items = (r.events ?? []).filter((e) => e.impact === 'High' && e.time >= now - 36e5).slice(0, 6); $('calendar').replaceChildren(...(items.length ? items.map((e) => el('li', {}, el('b', { textContent: `${e.currency} ` }), e.title, el('small', { textContent: [when(e.time), e.forecast && `forecast ${e.forecast}`, e.previous && `previous ${e.previous}`].filter(Boolean).join(' · ') }))) : [el('li', { className: 'dim', textContent: 'No high-impact event left this week.' })])); }).catch(() => { $('calendar').replaceChildren(el('li', { className: 'dim', textContent: 'The calendar did not answer.' })); });
