import { $, clock, el, left, load, money, pct, plot, save, tool, updown } from './core.js';

const RECORD = 'https://raw.githubusercontent.com/maddixmhn/arx-arena/record/arena.json', FRAMES = ['1m', '5m', '15m', '1h', '1d'], ASK = { direction: 'Up or down', size: 'Big or small' };
let set = { symbol: 'BTCUSDT', frame: '1m', question: 'direction', ...load('tlArena', {}) }, d = null, run = 0, timer, socket, price = null, session = [];
const say = (p, q = set.question) => (q === 'direction' ? (p > 0.5 ? 'Higher' : 'Lower') : p > 0.5 ? 'A big move' : 'A small move'), sure = (p) => Math.max(p, 1 - p);
const pawn = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#pawn'); s.append(u); return s; };

function board(deal) {
  const past = d.board.slice(-63); $('board').classList.toggle('deal', deal); $('board').setAttribute('aria-label', `The last ${past.length} forecasts: ${past.filter((x) => x.r).length} right, ${past.filter((x) => !x.r).length} wrong`);
  $('board').replaceChildren(...Array.from({ length: 64 }, (_, i) => { const m = past[i], dark = (Math.floor(i / 8) + i) % 2, s = el('div', { className: `sq${dark ? ' d' : ''}${m ? (m.r ? ' yes' : ' no') : ''}${i === 63 ? ' next' : ''}${i === 62 && !deal ? ' fresh' : ''}`, title: m ? `${clock(m.t)}: said ${say(m.p).toLowerCase()}, ${m.r ? 'right' : 'wrong'}` : i === 63 ? 'The next bar' : '' }); s.style.setProperty('--i', i); if (m) s.append(pawn()); return s; }));
}
function draw(deal) {
  const n = d.next, all = d.windows.at(-1), edge = all.right - all.usual, solid = all.range[0] > Math.max(0.5, all.usual), q = set.question; board(deal);
  $('w-elo').textContent = d.white; $('b-elo').textContent = d.black; $('call').textContent = `${say(n.p)}, ${pct(sure(n.p), 1)}`; $('why').textContent = q === 'direction' ? `Will the next ${set.frame} bar of ${d.market.name} close above ${money(d.price)}?` : `Will ${d.market.name} move more than ${pct(Math.exp(n.limit) - 1, 2)} in the next ${set.frame} bar?`;
  const agree = (n.black > 0.5) === (n.p > 0.5); $('doubt').textContent = agree ? 'Expects white to be right' : 'Expects white to be wrong'; $('doubt-why').textContent = `Black has studied ${all.count.toLocaleString('en-US')} answers of white. It says ${say(n.black).toLowerCase()}, ${pct(sure(n.black), 1)}.`;
  $('scores').replaceChildren(...d.windows.map((w) => el('div', {}, el('span', { textContent: w.last === 'all' ? `All ${w.count.toLocaleString('en-US')}` : `Last ${w.last}` }), el('b', { className: 'num', textContent: pct(w.right) }), el('small', { textContent: `usual answer ${pct(w.usual)}` }))));
  $('truth').textContent = `${solid ? `White is ${(edge * 100).toFixed(1)} points better than the usual answer.` : 'White has no proven lead here.'} Over all bars the true share lies between ${pct(all.range[0], 1)} and ${pct(all.range[1], 1)}. On the fifth of bars where white was surest it was right ${pct(d.sure.right, 1)} of the time. ${q === 'direction' ? 'The last 10 or 25 swing widely by luck; trust the long count.' : 'This tells how far the price will travel, not which way.'}`;
  $('line').replaceChildren(plot([{ points: d.line.map(([, v], i) => [i, v]), color: '#fafafa' }, { points: [[0, 0.5], [d.line.length - 1, 0.5]], color: '#ffffff45' }], { h: 210, y: (v) => pct(v), x: (i) => { const t = new Date(d.line[Math.round(i)][0]); return d.length >= 864e5 ? t.getUTCFullYear() : t.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } }));
  $('team').replaceChildren(el('thead', {}, el('tr', {}, ['Player', 'Says now', 'Last 100', 'All', 'Weight'].map((h, i) => el('th', { textContent: h, className: i ? 'r' : '' })))), el('tbody', {}, [...n.players].sort((a, b) => b.weight - a.weight).map((p) => el('tr', {}, el('td', {}, p.name, el('small', { textContent: p.job })), el('td', { className: 'r num', textContent: `${say(p.p)} ${pct(sure(p.p))}` }), ...[p.right[3], p.right[4], p.weight].map((v) => el('td', { className: 'r num', textContent: pct(v) }))))));
}
function log() {
  const done = session.filter((s) => s.right != null); $('session-note').textContent = done.length ? `${done.filter((s) => s.right).length} of ${done.length} right so far.` : 'Each forecast is written here before its bar closes.';
  $('session').replaceChildren(el('tbody', {}, session.slice(-8).reverse().map((s) => el('tr', {}, el('td', { className: 'num', textContent: clock(s.made, true) }), el('td', { textContent: `${s.name}: ${say(s.p, s.q).toLowerCase()}, ${pct(sure(s.p))}` }), el('td', { className: `r ${s.right == null ? '' : updown(s.right ? 1 : -1)}`, textContent: s.right == null ? 'waiting' : s.right ? 'right' : 'wrong' })))));
}
async function ask(deal) {
  clearTimeout(timer); const me = run; try {
    const n = await tool('arena', { ...set, v: deal ? '' : Math.floor(Date.now() / 5000) }); if (me !== run) return; const fresh = !d || n.from !== d.from; d = n; price ??= n.now;
    if (fresh) { for (const s of session) if (s.right == null && s.key === key()) { const m = d.board.find((x) => x.t > s.from); if (m) s.right = !!((s.p > 0.5) === !!m.y); } if (!session.some((s) => s.key === key() && s.from === d.from)) session.push({ key: key(), name: d.market.name, q: set.question, from: d.from, p: d.next.p, made: Date.now(), right: null }); draw(deal); log(); }
    const end = d.from + 2 * d.length, wait = end - Date.now(); timer = setTimeout(() => ask(false), wait > 0 ? Math.min(wait + 1500, 6e5) : 6000);
  } catch (e) { if (me === run) { $('call').textContent = d ? $('call').textContent : e.message; timer = setTimeout(() => ask(deal), 10000); } }
}
const key = () => `${set.symbol}/${set.frame}/${set.question}`;
function live() { socket?.close(); socket = null; price = null; if (!/USDT$/.test(set.symbol)) return; const s = new WebSocket(`wss://data-stream.binance.vision/ws/${set.symbol.toLowerCase()}@miniTicker`); s.onmessage = (e) => { price = +JSON.parse(e.data).c; }; s.onclose = () => { if (s === socket) setTimeout(live, 5000); }; socket = s; }
function choose(change) { const market = change.symbol && change.symbol !== set.symbol; set = { ...set, ...change }; if (!/USDT$/.test(set.symbol)) set.frame = set.symbol.startsWith('IR:') ? '1d' : set.frame === '1m' ? '1d' : set.frame; save('tlArena', set); run++; d = null; $('call').textContent = 'Setting up the board…'; $('why').textContent = ''; controls(); if (market) live(); ask(true); }
function controls() {
  const seg = (id, list, on, pick) => $(id).replaceChildren(...list.map(([v, t]) => el('button', { textContent: t, ariaPressed: String(v === on), onclick: () => pick(v) })));
  seg('frame', FRAMES.filter((f) => (set.symbol.startsWith('IR:') ? f === '1d' : true)).map((f) => [f, f]), set.frame, (frame) => choose({ frame })); seg('question', Object.entries(ASK), set.question, (question) => choose({ question })); $('symbol').value = set.symbol;
}
setInterval(() => { if (!d) return; const end = d.from + 2 * d.length, ms = end - Date.now(), going = d.opens != null || /USDT$/.test(set.symbol); $('clock').textContent = going && ms > 0 ? left(ms) : money(price ?? d.now); const move = (price ?? d.now) / d.price - 1; $('clock-what').textContent = going && ms > 0 ? `until the result. Now ${money(price ?? d.now)}, ${move >= 0 ? '+' : ''}${pct(move, 2)}` : going ? 'waiting for the close' : 'The next bar starts when the market opens'; }, 500);

async function record() {
  try {
    const r = await fetch(`${RECORD}?t=${Math.floor(Date.now() / 300000)}`); if (!r.ok) throw 0; const a = await r.json(), rows = [['Up or down', 'direction/long/all'], ['Up or down, short memory', 'direction/short/all'], ['Big or small', 'size/long/all'], ['Big or small, short memory', 'size/short/all']];
    $('record').replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ['Question', '10', '25', '50', '100', 'All'].map((h, i) => el('th', { textContent: h, className: i ? 'r' : '' })))), el('tbody', {}, rows.map(([n, k]) => el('tr', {}, el('td', { textContent: n }), ...a.table[k].windows.map((w) => el('td', { className: 'r num', textContent: w.last === 'all' ? (w.count ? `${pct(w.right)} of ${w.count}` : '–') : w.count >= w.last ? pct(w.right) : '–' })))))), el('p', { className: 'dim', style: 'margin-top:12px', textContent: `Began ${new Date(a.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. ${a.count} settled, ${a.open.length} waiting. Last written ${clock(a.updated)}.` }), el('a', { href: 'https://github.com/maddixmhn/arx-arena/commits/record', textContent: 'See every entry', style: 'color:inherit' }));
  } catch { $('record').replaceChildren(el('p', { className: 'dim', textContent: 'The record has not started yet, or GitHub does not answer.' })); }
}
$('symbol').onchange = (e) => choose({ symbol: e.target.value });
const { markets } = await tool('markets').catch(() => ({ markets: [{ symbol: 'BTCUSDT', name: 'Bitcoin', group: 'Crypto' }] }));
$('symbol').append(...[...new Set(markets.map((m) => m.group))].map((g) => { const o = el('optgroup'); o.label = g; o.append(...markets.filter((m) => m.group === g).map((m) => el('option', { value: m.symbol, textContent: m.name }))); return o; }));
controls(); live(); ask(true); record(); setInterval(record, 600000); document.addEventListener('visibilitychange', () => { if (!document.hidden && d) ask(false); });
