import { $, el, load, save, tool, put, ago } from './core.js';
import { WORDS, card } from './fair-core.js';

const fa = new URLSearchParams(location.search).get('lang') === 'fa', w = WORDS[fa ? 'fa' : 'en'];
document.documentElement.lang = fa ? 'fa' : 'en'; document.documentElement.dir = fa ? 'rtl' : 'ltr';
document.title = `${w.title} · ARX Arena`;
for (const [id, text] of [['title', w.title], ['lead', w.lead], ['marketLabel', w.market], ['frameLabel', w.frame], ['go', w.check], ['intelTitle', w.intel], ['watchLabel', w.watch], ['show', w.show], ['foot', w.foot]]) $(id).textContent = text;
$('lang').textContent = fa ? 'English' : 'فارسی'; $('lang').href = fa ? '?lang=en' : '?lang=fa';
$('watch').value = load('arxWatch', 'BTC,ETH,SOL');

async function check() {
  $('go').disabled = true; $('summary').textContent = w.reading; put($('cards'));
  try {
    const r = await tool('fair', { symbol: $('symbol').value.trim().toUpperCase(), frame: $('frame').value });
    $('summary').textContent = r.summary + (r.missing?.length ? ` (${w.missing} ${r.missing.join(', ')})` : '');
    put($('cards'), r.findings.map((f) => card(f, w)).map((c) => el('article', { className: `card${c.found ? ' found' : ''}` },
      el('h3', {}, c.name, el('span', { className: 'tag', textContent: c.level })),
      el('div', { className: 'meter', role: 'img', ariaLabel: `${c.width}%` }, el('i', { style: `width:${c.width}%` })),
      el('p', { textContent: c.why }), c.counter && el('p', {}, el('b', { textContent: `${w.protect}: ` }), c.counter), el('small', { textContent: `${w.limits}: ${c.limits}` }))));
  } catch (e) { $('summary').textContent = e.message; } finally { $('go').disabled = false; }
}

async function intel() {
  const watch = $('watch').value.trim(); save('arxWatch', watch); $('intelState').textContent = '…'; put($('intel'));
  try {
    const r = await tool('intel', { watch });
    $('intelState').textContent = r.items.length ? (r.missing.length ? `${w.missing} ${r.missing.join(', ')}` : '') : w.empty;
    put($('intel'), r.items.map((i) => el('li', {}, el('span', {}, el('span', { className: 'tag', textContent: w.kinds[i.kind] ?? i.kind }), ' ', i.watching.length ? el('span', { className: 'tag long', textContent: `${w.watching}: ${i.watching.join(', ')}` }) : null, i.open ? el('span', { className: 'tag long', textContent: w.open }) : null),
      el('a', { href: i.link, target: '_blank', rel: 'noopener noreferrer', textContent: i.title, dir: 'auto' }), el('small', { textContent: [i.from, i.time ? ago(i.time) : null].filter(Boolean).join(' · ') }))));
  } catch (e) { $('intelState').textContent = e.message; }
}

$('ask').onsubmit = (e) => { e.preventDefault(); check(); };
$('watchForm').onsubmit = (e) => { e.preventDefault(); intel(); };
check(); intel();
