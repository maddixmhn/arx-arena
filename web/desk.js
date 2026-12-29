import { chat, robots, runRobots, tool } from './agents.js';

const $ = (id) => document.getElementById(id), store = (() => { try { localStorage.tlTest = 1; return localStorage; } catch { return {}; } })();
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`, price = (x) => (x == null ? '–' : x.toLocaleString('en-US', { maximumFractionDigits: x >= 100 ? 2 : x >= 1 ? 4 : 8, minimumFractionDigits: x >= 1 ? 2 : 0 }));
const now = { symbol: 'BTCUSDT', frame: '1d', name: 'Bitcoin', run: 0 };
let markets = [], frames = [], chart, series, lines = [], live, before = null, robotsTimer = null;

// Chart
const color = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function paint() {
  chart.applyOptions({ layout: { background: { color: color('--bg') }, textColor: color('--ink-2'), fontFamily: 'Manrope, sans-serif' }, grid: { vertLines: { visible: false }, horzLines: { color: color('--line') } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false } });
  series.applyOptions({ upColor: color('--up'), downColor: color('--down'), wickUpColor: color('--up'), wickDownColor: color('--down'), borderVisible: false });
}
const point = (b) => ({ time: Math.floor(b.time / 1000), open: b.open, high: b.high, low: b.low, close: b.close });
function showLast(v) {
  $('last').textContent = price(v);
  const c = before ? v / before - 1 : null; $('change').textContent = c == null ? '' : `${c >= 0 ? '+' : ''}${pct(c, 2)} this bar`; $('change').className = `num ${c >= 0 ? 'up' : 'down'}`;
}

function follow(m, run) {
  live?.close?.(); clearInterval(live?.timer); live = null;
  if (m.source === 'binance' && now.frame !== '1y') {
    const ws = new WebSocket(`wss://data-stream.binance.vision/ws/${m.symbol.toLowerCase()}@kline_${now.frame === '1mo' ? '1M' : now.frame}`); live = ws;
    ws.onmessage = (e) => { if (run !== now.run) return ws.close(); const k = JSON.parse(e.data).k; if (k.x) before = +k.c; series.update(point({ time: k.t, open: +k.o, high: +k.h, low: +k.l, close: +k.c })); if (!k.x) showLast(+k.c); };
  } else {
    live = { timer: setInterval(async () => { if (document.hidden) return; try { const c = await tool('candles', { symbol: m.symbol, frame: now.frame, count: 2 }); if (run === now.run && c.moving) { series.update(point(c.moving)); showLast(c.moving.close); } } catch { /* the next try may work */ } }, 20000) };
  }
}

// Decision and evidence
function decision(d) {
  const box = $('decision'), trade = d.action === 'long' || d.action === 'short';
  lines.forEach((l) => series.removePriceLine(l)); lines = [];
  box.replaceChildren(el('span', { className: 'dim', textContent: `${now.name}, ${now.frame}` }), el('h2', { className: d.action, textContent: d.action[0].toUpperCase() + d.action.slice(1) }), el('p', { textContent: `${d.why}.` }));
  if (trade) {
    const range = el('div', { className: 'span' }, el('i')); range.firstChild.style.cssText = `inset-inline-start:${pct(d.chanceRange[0])};width:${pct(d.chanceRange[1] - d.chanceRange[0])}`;
    const row = (k, v) => [el('dt', { textContent: k }), el('dd', { className: 'num', textContent: v })], dl = el('dl', { className: 'plan' });
    for (const [k, v] of [['Entry', price(d.entry)], ['Stop', price(d.stop)], ['Target', price(d.target)], ['Size for a 10,000 account', price(d.size)], ['Lost if the stop is hit', price(d.atRisk)], ['Out after', `${d.maxBars} bars`]]) dl.append(el('div', {}, ...row(k, v)));
    box.append(el('p', { className: 'dim', style: 'margin-top:14px', textContent: `Won ${pct(d.chance)} of ${d.pastTrades} past trades. True share is probably ${pct(d.chanceRange[0])} to ${pct(d.chanceRange[1])}.` }), range, dl);
    for (const [v, t, c] of [[d.entry, 'Entry', '--blue'], [d.stop, 'Stop', '--down'], [d.target, 'Target', '--up']]) lines.push(series.createPriceLine({ price: v, title: t, color: color(c), lineWidth: 1, lineStyle: 2 }));
  }
  box.append(el('small', { textContent: 'Research, not financial advice. Any trade can lose.' }));
  const t = el('table'); t.append(el('thead', {}, el('tr', {}, ...['Strategy', 'Side', 'Trades', 'Won', 'Average', 'Result'].map((h, i) => el('th', { textContent: h, className: i > 1 && i < 5 ? 'r' : '' })))));
  const body = el('tbody'); t.append(body);
  for (const i of [...d.ideas].sort((a, b) => b.proven - a.proven || (b.age != null) - (a.age != null) || b.all.averageR - a.all.averageR)) {
    const cell = (v, c = '') => el('td', { textContent: v, className: c });
    body.append(el('tr', {}, el('td', {}, i.name, el('span', { className: 'side dim', textContent: `, ${i.direction}` }), ' ', i.age != null ? el('span', { className: `tag ${i.direction}`, textContent: 'now' }) : null), cell(i.direction), cell(i.all.trades, 'r num'), cell(i.all.trades ? pct(i.all.winRate) : '–', 'r num'), cell(`${i.all.averageR >= 0 ? '+' : ''}${i.all.averageR.toFixed(2)} R`, `r num ${i.all.averageR >= 0 ? 'up' : 'down'}`), cell(i.proven ? 'Proven' : `Not proven: ${i.reasons[0]}`)));
  }
  $('p-evidence').replaceChildren(el('p', { className: 'dim', textContent: `Every signal since ${new Date(d.from).getUTCFullYear()}, after costs. 1 R is the amount at risk. Proven means at least 30 trades, a gain overall and in the newest 30%, better than entering at any time, and too good to be luck.` }), t);
}

async function open(symbol, frame = now.frame) {
  const run = ++now.run; Object.assign(now, { symbol, frame });
  document.querySelectorAll('#frames button').forEach((b) => b.setAttribute('aria-pressed', b.textContent === frame)); document.querySelectorAll('#list button').forEach((b) => b.setAttribute('aria-current', b.dataset.symbol === symbol));
  $('decision').replaceChildren(el('p', { className: 'dim', textContent: 'Testing 20 ideas on the past of this market…' })); $('p-evidence').replaceChildren(); $('sub').textContent = 'Loading prices…';
  history.replaceState(null, '', `#${encodeURIComponent(symbol)}/${frame}`);
  const failed = (e) => { if (run !== now.run) return; $('sub').textContent = e.message; $('decision').replaceChildren(el('p', { textContent: e.message }), el('button', { className: 'link', textContent: 'Try again', onclick: () => open(symbol, frame) })); };
  try {
    const c = await tool('candles', { symbol, frame, count: 1500 }); if (run !== now.run) return;
    now.name = c.market.name; $('name').textContent = now.name; $('sub').textContent = `${c.market.symbol} · ${c.market.group}`; document.title = `${now.name} · TradeLab`;
    before = c.bars.at(-1)?.close; const all = [...c.bars, ...(c.moving ? [c.moving] : [])], last = all.at(-1).close, digits = last >= 100 ? 2 : last >= 1 ? 4 : 6;
    series.applyOptions({ priceFormat: { type: 'price', precision: digits, minMove: 10 ** -digits } }); series.setData(all.map(point)); chart.timeScale().setVisibleLogicalRange({ from: all.length - 140, to: all.length + 6 }); chart.applyOptions({ timeScale: { timeVisible: /[smh]$/.test(frame), secondsVisible: frame === '1s' } });
    showLast(last); follow(c.market, run);
    const d = await tool('signal', { symbol, frame }); if (run === now.run) decision(d);
  } catch (e) { failed(e); }
}

// Markets
function list(actions = {}) {
  const box = $('list'); box.replaceChildren();
  for (const g of [...new Set(markets.map((m) => m.group))]) {
    box.append(el('h3', { textContent: g }));
    for (const m of markets.filter((x) => x.group === g)) {
      const a = actions[m.symbol], b = el('button', { onclick: () => { document.body.dataset.view = 'chart'; open(m.symbol); } }, m.name, a ? el('span', { className: `tag ${a}`, textContent: a }) : null);
      b.dataset.symbol = m.symbol; b.setAttribute('aria-current', m.symbol === now.symbol); box.append(b);
    }
  }
}
let known = null;
async function scan() {
  const b = $('scan'), frame = now.frame === '1s' || now.frame === '1y' ? '1d' : now.frame; b.disabled = true; b.textContent = 'Scanning…';
  try {
    const s = await tool('scan', { frame }), a = Object.fromEntries(s.rows.map((r) => [r.market.symbol, r.action])); list(a);
    const fresh = s.rows.filter((r) => /long|short/.test(r.action) && known && known[r.market.symbol] !== r.action);
    if (fresh.length && globalThis.Notification?.permission === 'granted') new Notification('TradeLab', { body: fresh.map((r) => `${r.market.name}: ${r.action}`).join('\n') });
    known = a; return s;
  } finally { b.disabled = false; b.textContent = 'Scan all'; }
}

// A century
async function century() {
  const box = $('p-history'); if (box.childElementCount) return;
  try {
    const u = (await tool('history', { part: 'us_market_daily' })).us_market_daily, y = Object.entries(u.years), f = (b, s) => el('div', {}, el('b', { className: 'num', textContent: b }), el('span', { textContent: s }));
    const bars = el('div', { className: 'years', role: 'img', ariaLabel: `Return of US shares in each year from ${y[0][0]} to ${y.at(-1)[0]}` });
    for (const [k, v] of y) { const i = el('i', { className: v < 0 ? 'neg' : '', title: `${k}: ${pct(v)}` }); i.style.setProperty('--v', Math.min(50, Math.abs(v) * 85)); bars.append(i); }
    const falls = el('table', {}, el('thead', {}, el('tr', {}, ...['Peak', 'Low', 'Fall', 'Back at the peak'].map((h) => el('th', { textContent: h }))))), tb = el('tbody'); falls.append(tb);
    for (const x of u.falls) tb.append(el('tr', {}, el('td', { textContent: x.peak }), el('td', { textContent: x.low }), el('td', { className: 'num down', textContent: pct(x.fall) }), el('td', { textContent: x.back || 'not yet' })));
    box.append(el('div', { className: 'facts' }, f(u.days.toLocaleString('en-US'), `trading days since ${u.from.slice(0, 4)}`), f(pct(u.yearly_average, 1), 'average gain a year, dividends included'), f(pct(u.up_years), 'of years were up'), f(pct(u.holding_days[5040].worst), 'worst result of holding 20 years'), f(pct(u.worst_days[0].change, 1), `worst day, ${u.worst_days[0].date}`)), bars, el('p', { className: 'dim', textContent: `Each bar is one year, ${y[0][0]} to ${y.at(-1)[0]}. US shares, before costs and tax.` }), el('h3', { style: 'margin:22px 0 8px;font-size:16px', textContent: 'Every fall of 20% or more' }), falls);
  } catch (e) { box.replaceChildren(el('p', { textContent: e.message })); }
}

// Robots
function robotPanel() {
  const flow = el('ol', { className: 'flow' }); for (const r of robots) { const li = el('li', { id: `r-${r.id}` }, el('b', { textContent: r.name }), el('p', { textContent: r.job })); flow.append(li); }
  const go = el('button', { className: 'pill main', textContent: 'Run on this market' }), watch = el('button', { className: 'pill', textContent: 'Watch all markets' });
  go.onclick = async () => { go.disabled = true; robots.forEach((r) => { $(`r-${r.id}`).className = ''; }); try { await runRobots({ symbol: now.symbol, frame: now.frame }, (id, state, text) => { const li = $(`r-${id}`); li.className = state; if (text) li.lastChild.textContent = text; }); } catch { /* the robot that failed shows why */ } go.disabled = false; };
  watch.setAttribute('aria-pressed', false);
  watch.onclick = async () => {
    if (robotsTimer) { clearInterval(robotsTimer); robotsTimer = null; watch.textContent = 'Watch all markets'; watch.setAttribute('aria-pressed', false); return; }
    await globalThis.Notification?.requestPermission?.(); watch.textContent = 'Watching. Stop'; watch.setAttribute('aria-pressed', true); robotsTimer = setInterval(() => scan().catch(() => {}), 300000); scan().catch(() => {});
  };
  $('p-robots').append(el('div', { className: 'row' }, go, watch), el('p', { className: 'dim', style: 'margin-top:10px', textContent: 'Six robots, one job each, in a line. The watch scans every market each 5 minutes while this page is open and tells you when a proven signal appears.' }), flow);
}

// Assistant
const talk = [], say = (text, className = '') => { const p = el('p', { textContent: text, className }); $('messages').append(p); $('messages').scrollTop = 1e9; return p; };
const model = () => { try { return JSON.parse(store.tlModel || 'null'); } catch { return null; } };
async function ask(text) {
  const m = model(); if (!m?.url || !m?.model) { say('Choose a model first. It can run on your own computer.'); $('setup').showModal(); return; }
  document.querySelectorAll('#messages .chip').forEach((c) => c.remove()); say(text, 'me'); talk.push({ role: 'user', content: text }); $('ask').querySelector('button').disabled = true; const wait = say('Thinking…', 'step');
  try { const a = await chat(m, talk, now, (t) => { wait.textContent = `Reading ${t}…`; }, AbortSignal.timeout(180000)); talk.push({ role: 'assistant', content: a }); wait.remove(); say(a || 'The model sent an empty answer.'); } catch (e) { talk.pop(); wait.remove(); say(e instanceof TypeError ? 'Cannot reach the model. Check the address, and that the service allows this page.' : e.message, 'step'); }
  $('ask').querySelector('button').disabled = false;
}

const PRESETS = [['9router', 'http://localhost:20128/v1'], ['Ollama', 'http://localhost:11434/v1'], ['LM Studio', 'http://localhost:1234/v1'], ['OpenRouter', 'https://openrouter.ai/api/v1'], ['OpenAI', 'https://api.openai.com/v1']];
function setup() {
  $('preset').append(...PRESETS.map(([n, u]) => el('option', { textContent: n, value: u }))); $('preset').onchange = (e) => { if (e.target.value) $('m-url').value = e.target.value; };
  $('mcp').textContent = `${location.origin}/api/mcp`; $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('mcp').textContent); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('mcp')); } };
  $('connect').onclick = () => { const m = model() || {}; $('m-url').value = m.url || ''; $('m-name').value = m.model || ''; $('m-key').value = m.key || ''; $('preset').value = PRESETS.some(([, u]) => u === m.url) ? m.url : ''; $('setup').showModal(); };
  $('setup').onclose = (e) => { if (e.target.returnValue === 'save') store.tlModel = JSON.stringify({ url: $('m-url').value.trim(), model: $('m-name').value.trim(), key: $('m-key').value.trim() }); };
  $('ask').onsubmit = (e) => { e.preventDefault(); const t = $('question').value.trim(); if (t && !$('ask').querySelector('button').disabled) { $('question').value = ''; ask(t); } };
  $('question').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); } };
  for (const t of ['Should I be long or short here, and why?', 'What usually happens after a 20% fall?', 'Which markets have a proven signal today?']) $('messages').append(el('button', { className: 'chip', textContent: t, onclick: () => ask(t) }));
}

function tabs() {
  const all = [...document.querySelectorAll('[role=tab]')], pick = (t) => { all.forEach((x) => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; }); if (t.id === 't-history') century(); };
  all.forEach((t, i) => { t.onclick = () => pick(t); t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = all[(i + d + all.length) % all.length]; pick(n); n.focus(); } }; });
}

chart = LightweightCharts.createChart($('chart'), { autoSize: true }); series = chart.addSeries(LightweightCharts.CandlestickSeries); paint(); tabs(); robotPanel(); setup();
$('theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.tlTheme = t; paint(); };
$('scan').onclick = () => scan().catch((e) => { $('sub').textContent = e.message; }); $('find').onsubmit = (e) => { e.preventDefault(); const s = $('symbol').value.trim().toUpperCase(); if (s) { open(s); $('symbol').value = ''; $('symbol').blur(); } };
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { document.body.dataset.view = b.dataset.go; }; });
({ markets, frames } = await tool('markets')); $('symbols').append(...markets.map((m) => el('option', { value: m.symbol, textContent: m.name })));
$('frames').append(...frames.map((f) => el('button', { textContent: f, onclick: () => open(now.symbol, f) }))); list();
const [s, f] = decodeURIComponent(location.hash.slice(1)).split('/'); await open(s || 'BTCUSDT', frames.includes(f) ? f : '1d');
