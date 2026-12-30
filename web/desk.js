import { boxes } from './boxes.js';
import { change, design, look, onLook, panel } from './look.js';
import { side } from './side.js';
import { builtin, model, route } from './brain.js';
import { $, el, load, save, store, tell, tool } from './core.js';
import { places } from './chart-core.js';
import { check, KINDS } from './robot-core.js';

const DESKS = [
  { name: 'Ten minutes', symbol: '^IXIC', frame: '1d', boxes: [['trade', 0, 0, 13, 14], ['chart', 13, 0, 11, 9, { symbol: 'QQQ', frame: '5m', on: ['EMA'] }], ['calendar', 13, 9, 11, 5], ['hours', 0, 14, 8, 6], ['size', 8, 14, 8, 6], ['journal', 16, 14, 8, 6]] },
  { name: 'World', symbol: 'BTCUSDT', frame: '1h', boxes: [['watch', 0, 0, 7, 14], ['chart', 7, 0, 17, 12, { cone: true, on: ['BOLL', 'VOL'] }], ['forecast', 7, 12, 9, 9], ['structure', 16, 12, 8, 12], ['mood', 0, 14, 7, 7], ['book', 7, 21, 9, 10], ['news', 16, 24, 8, 10]] },
  { name: 'Iran', symbol: 'IR:USD', frame: '1d', boxes: [['iran', 0, 0, 7, 9], ['chart', 7, 0, 17, 9, { on: ['MA'] }], ['toman', 0, 9, 7, 9], ['forecast', 7, 9, 8, 9], ['news', 15, 9, 9, 9, { topic: 'iran' }]] },
  { name: 'Economy', symbol: 'GC=F', frame: '1d', boxes: [['rates', 0, 0, 8, 9], ['economy', 8, 0, 8, 12], ['positions', 16, 0, 8, 9], ['century', 0, 9, 8, 10], ['link', 8, 12, 16, 9]] },
];
let { markets, frames } = { markets: [], frames: [] }, desks = load('tlDesks', null), at = load('tlAt', 0), grid, alive = new Map(), nextId = 1;
if (!Array.isArray(desks) || !desks.length) desks = structuredClone(DESKS).map((d) => ({ ...d, boxes: d.boxes.map(([type, x, y, w, h, state = {}]) => ({ type, x, y, w, h, state })) }));
at = Math.min(at, desks.length - 1); const cur = () => desks[at], keep = () => { save('tlDesks', desks); save('tlAt', at); };

// Robots
const robots = (() => {
  let list = load('tlRobots', []); const memory = new Map(), next = new Map(), seen = new Set(), changed = () => { save('tlRobots', list.map(({ said, ...r }) => r)); seen.forEach((f) => f()); };
  setInterval(() => { for (const r of list) { if (!r.on || (next.get(r.id) || 0) > Date.now()) continue; next.set(r.id, Date.now() + KINDS[r.kind].every * 1000); if (!memory.has(r.id)) memory.set(r.id, {}); check(r, tool, memory.get(r.id)).then((a) => { if (a.said !== r.said) { r.said = a.said; seen.forEach((f) => f()); } if (a.ring) { tell(r.name, a.ring); say(`${r.name}: ${a.ring}`); } }).catch(() => { r.said = 'The source did not answer. Trying again.'; }); } }, 2000);
  return {
    list: () => list, about: (r) => KINDS[r.kind].about(r), watch: (f) => { seen.add(f); return () => seen.delete(f); },
    add(r) { if (!Object.hasOwn(KINDS, r.kind)) throw new Error('No such robot'); if (r.kind === 'price' && !(r.symbol && r.level > 0)) throw new Error('A price robot needs a market and a level'); if (r.kind === 'line' && !(r.symbol && frames.includes(r.frame) && Number.isFinite(r.value) && Number.isFinite(r.slope))) throw new Error('A line robot needs a line on a chart'); if (r.kind === 'news' && !r.word) throw new Error('A news robot needs a word'); const name2 = markets.find((m) => m.symbol === r.symbol)?.name, name = { opening: 'Ten-minute trade', signal: 'Proven signals', news: `News: ${r.word}`, line: `${name2 || r.symbol} ${r.frame}, line at ${Number(r.value?.toPrecision(6))}`, price: `${name2 || r.symbol} ${r.above ? 'above' : 'below'} ${r.level}` }[r.kind], full = { ...r, id: crypto.randomUUID?.() || String(Math.random()), name, name2, on: true }; list = [...list.filter((x) => x.name !== name), full]; changed(); globalThis.Notification?.permission === 'default' && Notification.requestPermission(); return full; },
    set(id, p) { list = list.map((r) => (r.id === id ? { ...r, ...p } : r)); changed(); }, remove(id) { list = list.filter((r) => r.id !== id); changed(); },
    download() { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(list.map(({ id, said, name2, ...r }) => r), null, 2)], { type: 'application/json' })), download: 'robots.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
  };
})();

// The desk, as boxes and the agent see it
const desk = {
  robots, get markets() { return markets; }, get symbol() { return cur().symbol; }, get frameNow() { return cur().frame; },
  pick(symbol, frame) { const s = String(symbol).toUpperCase(); if (s === cur().symbol && (!frame || frame === cur().frame)) return; cur().symbol = s; if (frames.includes(frame)) cur().frame = frame; if (s.startsWith('IR:')) cur().frame = '1d'; keep(); for (const b of alive.values()) if (b.box.pinned == null || !b.box.pinned) { if (boxes[b.box.type].linked) delete b.box.state.symbol; if (frame || s.startsWith('IR:')) delete b.box.state.frame; b.api.market?.(); } },
  frame(f) { desk.pick(cur().symbol, f); },
  open(type, state = {}) { $('empty').hidden = true; const old = [...alive.values()].find((b) => b.box.type === type && (!state.symbol || b.box.state.symbol === state.symbol)); document.body.dataset.view === 'agent' && innerWidth <= 820 && type === 'trade' && (document.body.dataset.view = 'desk'); if (old) { old.item.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); old.item.classList.remove('new'); void old.item.offsetWidth; old.item.classList.add('new'); return old; } const b = { type, w: boxes[type].w, h: boxes[type].h, state: { ...state } }; cur().boxes.push(b); const made = mount(b, true); keep(); setTimeout(() => made.item.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80); return made; },
  /** A design by name, some settings, or nothing to open the panel. */
  look(what) { if (typeof what === 'string') return design(what); if (what) { change(what); return true; } panel(true); return true; },
  hire: (o) => crew.hire(o), team: () => crew.team(), notes: () => crew.notes(),
  clear() { [...alive.values()].forEach((b) => b.close()); },
};

function mount(box, fresh) {
  const def = boxes[box.type]; if (!def) return null; box.state ??= {};
  const what = el('span', { className: 'what' }), body = el('div', { className: 'body' }), pin = def.linked && el('button', { textContent: '⚲', ariaLabel: 'Keep this market in the box', title: 'Keep this market in the box', ariaPressed: !!box.pinned }), close = el('button', { textContent: '×', ariaLabel: `Close ${def.name}` });
  const content = el('div', { className: 'grid-stack-item-content' }, el('div', { className: 'bar' }, el('h2', { textContent: def.name }), what, pin, close), body), item = el('div', { className: `grid-stack-item${fresh ? ' new' : ''}` }, content);
  const one = grid.getColumn() === 1; if (one) item.setAttribute('gs-auto-position', 'true');
  for (const k of one ? ['h'] : ['x', 'y', 'w', 'h']) if (box[k] != null) item.setAttribute(`gs-${k}`, one && box.type === 'trade' ? Math.max(17, box[k]) : box[k]); item.setAttribute('gs-min-w', 4); item.setAttribute('gs-min-h', 4); const id = nextId++; item.box = box;
  $('grid').append(item); grid.makeWidget(item);
  const ctx = { desk, robots, markets, frames, state: box.state, symbol: () => box.state.symbol || cur().symbol, frame: () => box.state.frame || cur().frame, title: (t) => { what.textContent = t; }, changed: keep, open: desk.open, pick: (s) => desk.pick(s) };
  const b = { box, item, api: def.make(body, ctx) || {}, close() { b.api.stop?.(); alive.delete(id); grid.removeWidget(item); cur().boxes = cur().boxes.filter((x) => x !== box); keep(); $('empty').hidden = alive.size > 0; } }; alive.set(id, b);
  close.onclick = b.close; if (pin) pin.onclick = () => { box.pinned = !box.pinned; if (box.pinned) { box.state.symbol = ctx.symbol(); box.state.frame = ctx.frame(); } else { delete box.state.symbol; delete box.state.frame; b.api.market?.(); } pin.setAttribute('aria-pressed', box.pinned); keep(); };
  return b;
}
function show(i) {
  at = i; alive.forEach((b) => b.api.stop?.()); alive.clear(); grid?.destroy(false); $('grid').replaceChildren(); $('grid').className = 'grid-stack';
  grid = GridStack.init({ column: 24, cellHeight: 44, margin: look.gap, float: false, handle: '.bar', animate: true, resizable: { handles: 'se,s,e,w,sw' }, columnOpts: { columnMax: 24, breakpoints: [{ w: 819, c: 1 }] } }, $('grid'));
  grid.batchUpdate(); [...cur().boxes].sort((a, b) => (a.y ?? 1e6) - (b.y ?? 1e6) || (a.x ?? 0) - (b.x ?? 0)).forEach((b) => mount(b)); grid.batchUpdate(false); $('empty').hidden = cur().boxes.length > 0;
  grid.on('change', (_, items) => { if (grid.getColumn() !== 24) return; items.forEach((n) => { const b = n.el.box; if (b) Object.assign(b, { x: n.x, y: n.y, w: n.w, h: n.h }); }); keep(); }); keep(); tabs();
}
function tabs() {
  $('tabs').replaceChildren(...desks.map((d, i) => el('button', { role: 'tab', ariaSelected: i === at, textContent: d.name, title: i === at ? 'Click again to rename' : '', onclick: () => { if (i !== at) return show(i); const n = prompt('Name of this desk. Leave empty to delete it.', d.name); if (n == null) return; if (n.trim()) d.name = n.trim().slice(0, 24); else if (desks.length > 1) { desks.splice(i, 1); return show(0); } keep(); tabs(); } })));
}

/** A new desk of charts: different markets, or one market in several time frames. */
function layout(n, one) {
  const now = cur(), list = [now.symbol, ...['BTCUSDT', 'GC=F', 'EURUSD=X', '^GSPC', 'ETHUSDT', 'CL=F', '^IXIC', 'SI=F', ...markets.map((m) => m.symbol)].filter((x) => x !== now.symbol && markets.some((m) => m.symbol === x))], spans = ['5m', '15m', '1h', '1d'];
  desks.push({ name: one ? `${markets.find((m) => m.symbol === now.symbol)?.name || now.symbol}, ${n} times` : `${n} charts`, symbol: now.symbol, frame: now.frame, boxes: places(n).map(([x, y, w, h], i) => ({ type: 'chart', x, y, w, h, ...(!one && { pinned: true }), state: { on: ['EMA'], ...(one ? { frame: now.symbol.startsWith('IR:') ? '1d' : spans[i] } : { symbol: list[i], frame: list[i].startsWith('IR:') ? '1d' : now.frame }) } })) }); show(desks.length - 1);
}

// Boxes to choose from, and the finder
function gallery() { const pickLayout = (name, about, ...a) => el('button', { onclick: () => { $('gallery').close(); document.body.dataset.view = 'desk'; layout(...a); } }, el('b', { textContent: name }), el('span', { textContent: about })); $('cards').replaceChildren(el('h3', { textContent: 'Chart layouts, on a new desk' }), el('div', { className: 'cards' }, [2, 3, 4, 6, 8].map((n) => pickLayout(`${n} charts`, 'Each keeps its own market', n)), pickLayout('4 time frames', 'One market from 5 minutes to a day', 4, true)), ...[...new Set(Object.values(boxes).map((b) => b.kind))].flatMap((k) => [el('h3', { textContent: k }), el('div', { className: 'cards' }, Object.entries(boxes).filter(([, b]) => b.kind === k).map(([id, b]) => el('button', { onclick: () => { $('gallery').close(); document.body.dataset.view = 'desk'; desk.open(id); } }, el('b', { textContent: b.name }), el('span', { textContent: b.about }))))])); $('gallery').showModal(); }
const finder = (() => {
  let rows = [], on = 0, timer, turn = 0; const draw = () => { $('fr').replaceChildren(...rows.map((r, i) => el('li', { role: 'option', id: `f${i}`, ariaSelected: i === on, onclick: () => go(i) }, r.name, el('small', { textContent: r.about })))); $('fq').setAttribute('aria-activedescendant', `f${on}`); $(`f${on}`)?.scrollIntoView({ block: 'nearest' }); }, go = (i) => { const r = rows[i]; if (!r) return; $('finder').close(); document.body.dataset.view = 'desk'; r.box ? desk.open(r.box) : (desk.pick(r.symbol), desk.open('chart')); };
  const find = () => { const q = $('fq').value.trim().toLowerCase(), hit = (s) => s.toLowerCase().includes(q); rows = [...Object.entries(boxes).filter(([, b]) => hit(`${b.name} ${b.about}`)).map(([box, b]) => ({ box, name: b.name, about: 'box' })), ...markets.filter((m) => hit(`${m.name} ${m.symbol}`)).map((m) => ({ symbol: m.symbol, name: m.name, about: m.group }))].slice(0, 40); on = 0; draw(); clearTimeout(timer); const me = ++turn; if (q.length > 1) timer = setTimeout(async () => { try { const { found } = await tool('find', { text: q }); if (me !== turn) return; rows = [...rows, ...found.filter((f) => !rows.some((r) => r.symbol === f.symbol)).map((f) => ({ symbol: f.symbol, name: f.name, about: `${f.symbol}, ${f.place || f.kind}` }))]; draw(); } catch { /* the listed markets are enough */ } }, 300); };
  $('fq').oninput = find; $('fq').onkeydown = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && rows.length) { e.preventDefault(); on = (on + d + rows.length) % rows.length; draw(); } else if (e.key === 'Enter') { e.preventDefault(); go(on); } };
  return () => { $('fq').value = ''; $('finder').showModal(); find(); };
})();

// Talk
const talk = [], line = (e) => { $('messages').append(e); $('messages').scrollTop = 1e9; return e; }; function say(text, className = '') { return line(el('p', { textContent: text, className })); }
const saved = () => { const l = load('tlModels', null); if (l) return l; const one = load('tlModel', null); return one?.model ? [one] : []; }, brain = () => saved()[0] || null, label = () => { const l = saved(); $('model').textContent = l.length ? `${l[0].model.split('/').pop().slice(0, 20)}${l.length > 1 ? ` +${l.length - 1}` : ''}` : 'Built-in brain'; };
async function order(text) {
  $('messages').querySelector('.hello')?.remove(); $('messages').querySelector('.ideas')?.remove(); say(text, 'me'); const b = $('ask').querySelector('button'), wait = say('Thinking…', 'step'), step = (t) => { wait.textContent = t; }, m = brain(); b.disabled = true; talk.push({ role: 'user', content: text });
  try { const r = m ? await route(saved().map(m=>({...m,model:m.large||m.model})), talk.slice(-20), desk, step) : { text: await builtin(text, desk, step) }; talk.push({ role: 'assistant', content: r.text }); wait.remove(); say(r.text); if (r.by && r.by !== m.model) say(`Answered by ${r.by}.`, 'step'); } catch (e) { talk.pop(); wait.remove(); say(e instanceof TypeError ? 'Cannot reach it. Check the address of the model, and that it allows this page.' : e.message, 'step'); }
  b.disabled = false;
}
const PRESETS = [['9router', 'http://localhost:20128/v1'], ['Ollama', 'http://localhost:11434/v1'], ['LM Studio', 'http://localhost:1234/v1'], ['OpenRouter', 'https://openrouter.ai/api/v1'], ['Groq', 'https://api.groq.com/openai/v1'], ['OpenAI', 'https://api.openai.com/v1'], ['xAI, Grok', 'https://api.x.ai/v1']];
$('preset').append(...PRESETS.map(([n, u]) => el('option', { textContent: n, value: u }))); $('preset').onchange = (e) => { if (e.target.value) { $('m-key').value=''; $('m-url').value = e.target.value; } }; $('mcp').textContent = `${location.origin}/api/mcp`;
$('m-url').oninput = () => { $('m-key').value=''; };
$('model').onclick = () => { const m = brain() || {}; $('m-url').value = m.url || ''; $('m-name').value = m.model || ''; $('m-key').value = m.key || ''; $('preset').value = PRESETS.some(([, u]) => u === m.url) ? m.url : ''; $('chain').replaceChildren(...saved().map((x, i) => el('li', {}, `${i + 1}. ${x.model} `, el('button', { type: 'button', className: 'chip', textContent: 'Remove', onclick: (e) => { save('tlModels', saved().filter((y) => y.url !== x.url || y.model !== x.model)); e.target.closest('li').remove(); label(); } })))); $('setup').returnValue = ''; $('setup').showModal(); };
$('setup').onclose = (e) => { if (e.target.returnValue === 'builtin') { save('tlModels', []); save('tlModel', null); } if (e.target.returnValue === 'save' && $('m-url').value && $('m-name').value) { const m = { ...saved().find(x=>x.url===$('m-url').value.trim()), url: $('m-url').value.trim(), model: $('m-name').value.trim(), key: $('m-key').value.trim() }; save('tlModels', [m, ...saved().filter((x) => x.url !== m.url || x.model !== m.model)].slice(0, 6)); } label(); };
$('ask').onsubmit = (e) => { e.preventDefault(); const t = $('question').value.trim(); if (t && !$('ask').querySelector('button').disabled) { $('question').value = ''; order(t); } }; $('question').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); } };
line(el('div', { className: 'hello' }, el('h1', { textContent: 'What do we trade?' }), el('p', { textContent: 'Say it in English or Persian. I open the boxes, work it out and watch it for you.' }))); line(el('div', { className: 'ideas' }, ['What should I trade in ten minutes today?', 'طلا رو پیش‌بینی کن', 'Tell me when bitcoin is below 45000', 'Show the order book of ether'].map((t) => el('button', { textContent: t, dir: 'auto', onclick: () => order(t) }))));

// A phone shows one column in reading order; coming back to a wide window restores the saved places
let narrow = innerWidth <= 820, turnTimer; addEventListener('resize', () => { const n = innerWidth <= 820; if (n === narrow) return; narrow = n; clearTimeout(turnTimer); turnTimer = setTimeout(() => show(at), 250); });

// Start
if (innerWidth <= 820) document.body.dataset.view = 'desk';
label(); const crew = side(desk, { add: gallery, find: finder, settings: () => panel(), say, ready: () => saved().length > 0, think: async (prompt) => (await route(saved(), [{ role: 'user', content: prompt }], desk, () => {}, (m, t, d, s) => model(m, t, d, s, true))).text });
$('empty').querySelector('button').onclick = gallery; $('gear2').onclick = () => panel(); $('palette').onclick = finder; document.querySelector('[data-close]').onclick = () => $('gallery').close(); $('new').onclick = () => { desks.push({ name: `Desk ${desks.length + 1}`, symbol: cur().symbol, frame: cur().frame, boxes: [] }); show(desks.length - 1); };
document.querySelectorAll('dialog').forEach((d) => { d.onclick = (e) => { if (e.target === d) d.close(); }; }); document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { document.body.dataset.view = b.dataset.go; dispatchEvent(new Event('resize')); }; });
addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); finder(); } }); $('theme').onclick = () => change({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' });
let soon; onLook(() => { cancelAnimationFrame(soon); soon = requestAnimationFrame(() => { if (grid && grid.getMargin() !== look.gap) grid.margin(look.gap); alive.forEach((b) => b.api.theme?.()); }); });
try { ({ markets, frames } = await tool('markets')); show(at); const [sym, fr] = decodeURIComponent(location.hash.slice(1)).split('/'); if (sym) { history.replaceState(null, '', location.pathname); desk.pick(sym, fr); desk.open('chart', {}); desk.open('signal'); } } catch { $('empty').hidden = false; $('empty').querySelector('h2').textContent = 'ARX Arena does not answer'; $('empty').querySelector('p').textContent = 'Check your connection and load the page again.'; }
