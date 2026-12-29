// The first box: the ten-minute trade of today, step by step, with a clock.
import { $, clock, el, left, load, money, pct, put, save, tell, tool, updown } from './core.js';

const GRADE = { proven: 'Proven on the past', promising: 'Promising, not proven yet', weak: 'Weak past: watch only' };
const SAY = {
  before: () => ['Not yet', 'Nothing to do before the opening of New York. Come back then; this page rings two minutes before.'],
  range: (n) => ['Wait', `The first five minutes are forming.${n.high ? ` High ${money(n.high)}, low ${money(n.low)} so far.` : ''} Do not enter.`],
  armed: (n) => ['Get ready', `Long if it goes above ${money(n.high)}. Short if it goes below ${money(n.low)}.`],
  trade: (n) => [n.side === 'long' ? 'Go long' : 'Go short', `Broke the first candle ${n.side === 'long' ? 'upwards' : 'downwards'} at ${clock(n.enteredAt)}. If you are more than two minutes late, leave it.`],
  done: (n) => ['Close', `${n.why}. ${n.r == null ? '' : `Result ${n.r >= 0 ? '+' : ''}${n.r.toFixed(2)} R. `}That was the trade of today.`],
  none: () => ['No trade today', 'The price stayed inside its first candle for 30 minutes.'],
  closed: () => ['No prices', 'No price has come since the opening. A holiday, or the source is late.'],
  late: (n) => ['Use your own chart', `Prices here are about ${n.late} min late, too late for this trade. Follow the rule below on the chart of your broker.`],
  nodata: () => ['No prices', 'The price source did not answer. Trying again.'],
};

export function tradeBox(body, ctx) {
  let d = null, pick = load('tlOpening', 'QQQ'), timer, tick, spoken = null, dead = false;
  const draw = () => {
    if (!d) return; const m = d.rows.find((r) => r.symbol === pick) || d.rows[0], n = m.now, [head, text] = SAY[n.step](n), until = n.until ?? d.open;
    const account = load('tlAccount', 1000), risk = load('tlRisk', 1), lose = (account * risk) / 100, mood = n.step === 'trade' ? n.side : n.step === 'done' ? 'stop' : n.step === 'armed' ? 'ready' : '';
    const line = (k, v, c) => el('div', {}, el('dt', { textContent: k }), el('dd', { className: `num ${c || ''}`, textContent: v }));
    const facts = n.side ? [line('Entry', money(n.entry)), line('Stop', money(n.stop), 'down'), line('Close at', clock(n.closeAt)), n.step === 'trade' && line('Now', `${n.r >= 0 ? '+' : ''}${n.r.toFixed(2)} R`, updown(n.r)), line(`Size to lose ${money(lose)}`, `${(lose / Math.abs(n.entry - n.stop)).toFixed(2)} units`)] : [line('Opens at', clock(d.open)), line('Where', m.name), line('Indicator', 'First 5-minute range'), line('Close', '5 to 10 min after entry')];
    body.className = `body trade ${mood}`;
    put(body, el('div', { className: 'opts', role: 'group', ariaLabel: 'Market' }, d.rows.map((r) => el('button', { textContent: `${r.name} ${r.past ? pct(r.past.winRate) : ''}`, ariaPressed: r === m, onclick: () => { pick = r.symbol; save('tlOpening', pick); spoken = null; draw(); } }))),
      el('div', { className: 'call' }, el('div', {}, el('h3', { textContent: head }), el('p', { textContent: text })), ['closed', 'none', 'done', 'late', 'nodata'].includes(n.step) ? null : el('div', { className: 'count' }, el('b', { className: 'num', id: 'count', data: { until }, textContent: left(until - Date.now()) }), el('span', { textContent: { before: 'until New York opens', range: 'until the range is set', armed: 'left to break', trade: 'until you close' }[n.step] || '' }))),
      el('dl', { className: 'kv' }, facts),
      m.past && el('div', { className: 'proof' }, el('span', { className: `tag ${m.grade === 'weak' ? '' : 'long'}`, textContent: GRADE[m.grade] }), el('p', { textContent: `Won ${m.past.wins} of ${m.past.trades} days, ${m.past.averageR >= 0 ? '+' : ''}${m.past.averageR.toFixed(2)} R on average after costs. With so few days the true share can be anywhere from ${pct(m.past.winRange[0])} to ${pct(m.past.winRange[1])}.` }),
        el('div', { className: 'runs', role: 'img', ariaLabel: 'Result of the last 12 days' }, m.last.map((t) => el('i', { className: updown(t.r), title: `${t.date} ${t.side} ${t.r.toFixed(2)} R`, style: `height:${Math.min(100, 18 + Math.abs(t.r) * 40)}%` })))),
      el('details', {}, el('summary', { textContent: 'The rule, and your account' }), el('ol', {}, d.rule.map((r) => el('li', { textContent: r }))), el('p', { className: 'dim', textContent: `At a broker look for ${m.also}. Its prices differ from these, so read the first candle on its own chart.` }),
        el('div', { className: 'field' }, [['Account', 'tlAccount', account], ['Lose at most, %', 'tlRisk', risk]].map(([k, key, v]) => el('label', { textContent: k }, el('input', { type: 'number', min: 0, step: 'any', value: v, onchange: (e) => { const x = Number(e.target.value); if (x > 0 && (key !== 'tlRisk' || x <= 5)) save(key, x); draw(); } }))))),
      el('div', { className: 'row' }, el('button', { className: 'pill', textContent: 'Show the chart', onclick: () => ctx.open('chart', { symbol: m.symbol, frame: '5m' }) }), globalThis.Notification?.permission === 'default' && el('button', { className: 'pill main', textContent: 'Ring me', onclick: async () => { await Notification.requestPermission(); draw(); } })));
    const key = `${pick}:${n.step}:${d.open}`;
    if (spoken && spoken !== key) { if (n.step === 'trade') tell(`${head}: ${m.name}`, `Entry ${money(n.entry)}, stop ${money(n.stop)}, close at ${clock(n.closeAt)}`, n.side === 'long'); if (n.step === 'done') tell(`Close: ${m.name}`, text, false); if (n.step === 'armed') tell(`Get ready: ${m.name}`, text); }
    spoken = key;
  };
  let warned = 0;
  const ask = async () => {
    clearTimeout(timer); try { d = await tool('today'); if (dead) return; if (!body.contains(document.activeElement) || !/INPUT/.test(document.activeElement.tagName)) { const open = body.querySelector('details')?.open; draw(); if (open) body.querySelector('details').open = true; } } catch (e) { if (!d && !dead) put(body, el('p', { className: 'load', textContent: e.message })); }
    if (!dead) { const gap = d ? d.open - Date.now() : 1e9; timer = setTimeout(ask, gap < 60000 && gap > -45 * 60000 ? 5000 : 120000); }
  };
  tick = setInterval(() => { const c = $('count'); if (c && body.contains(c)) { const ms = c.dataset.until - Date.now(); c.textContent = left(ms); if (ms <= 0 && ms > -1500) ask(); } if (d && warned !== d.open && d.open - Date.now() < 120000 && d.open > Date.now()) { warned = d.open; tell('Two minutes', 'New York opens. Open your chart, do not enter yet.'); } }, 1000);
  body.append(el('p', { className: 'load', textContent: 'Reading the openings of the last months…' })); ask();
  return { stop() { dead = true; clearTimeout(timer); clearInterval(tick); } };
}
