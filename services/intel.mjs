// Intel: hacks, scams, manipulation cases and exchange trouble from public sources, tied to the
// markets a user watches. Each source is used as its terms allow: headline, date and a link to the
// publisher. Nothing is stored. Terms were read on 1 January 2027; see docs/FAIR.md.
import { Refused } from '../engine/data.mjs';

export const SOURCES = [
  { id: 'rekt', name: 'rekt.news', kind: 'hack', url: 'https://rekt.news/rss/feed.xml', terms: 'Its terms allow reuse of the RSS feed.' },
  { id: 'sec-litigation', name: 'SEC litigation releases', kind: 'enforcement', url: 'https://www.sec.gov/enforcement-litigation/litigation-releases/rss', terms: 'Work of the US government.' },
  { id: 'sec-press', name: 'SEC press releases', kind: 'enforcement', url: 'https://www.sec.gov/news/pressreleases.rss', terms: 'Work of the US government.', only: /fraud|manipulat|pump|spoof|wash|ponzi|scheme|crypto|digital asset|insider|scam/i },
  { id: 'cftc', name: 'CFTC enforcement', kind: 'enforcement', url: 'https://www.cftc.gov/RSS/RSSENF/rssenf.xml', terms: 'Work of the US government. The CFTC paused its feeds in October 2026; missing answers are normal.' },
  { id: 'bafin', name: 'BaFin measures and sanctions', kind: 'warning', url: 'https://www.bafin.de/EN/service/rss/_function/RSS_Massnahmen.xml', terms: 'Reuse allowed with the source named: BaFin.' },
  { id: 'kraken', name: 'Kraken status', kind: 'status', url: 'https://status.kraken.com/api/v2/incidents.json', terms: 'Public status page.' },
  { id: 'coinbase', name: 'Coinbase status', kind: 'status', url: 'https://status.coinbase.com/api/v2/incidents.json', terms: 'Public status page.' },
  // DefiLlama's terms allow personal, non-commercial use and forbid republishing without permission,
  // so the hosted app leaves it off. Someone who runs ARX Arena for themselves can set ARX_INTEL_DEFILLAMA=1.
  { id: 'defillama', name: 'DefiLlama hacks', kind: 'hack', url: 'https://api.llama.fi/hacks', terms: 'Personal, non-commercial use only. Off unless ARX_INTEL_DEFILLAMA=1.', optIn: 'ARX_INTEL_DEFILLAMA' },
];

const NAMES = { BTC: ['bitcoin'], ETH: ['ether', 'ethereum'], SOL: ['solana'], XRP: ['ripple'], BNB: ['binance'], DOGE: ['dogecoin'], USDT: ['tether'], USDC: ['circle'], ADA: ['cardano'], TRX: ['tron'], AVAX: ['avalanche'], ARB: ['arbitrum'], OP: ['optimism'], MATIC: ['polygon'], POL: ['polygon'], SUI: ['sui'], TON: ['toncoin'], LINK: ['chainlink'] };
const KINDS = [['hack', /hack|exploit|drain|stolen|breach|attack|rekt|bridge/i], ['scam', /rug|scam|ponzi|fraud|phish|fake|unauthori[sz]ed/i], ['manipulation', /manipulat|spoof|wash|pump|insider|front-?run/i], ['status', /outage|degraded|maintenance|incident|delay|halt/i]];
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s) => (s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; }).replace(/&(\w+);/g, (m, n) => NAMED[n] ?? m).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const safe = (l) => (/^https?:\/\//.test(l || '') ? l : null);

/** Items of an RSS or Atom feed: title, a short summary, link and time. */
export function parseFeed(xml, source) {
  return [...String(xml).matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].slice(0, 60).map(([x]) => {
    const tag = (n) => plain(x.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1]), href = x.match(/<link[^>]*href="([^"]+)"/)?.[1];
    const time = Date.parse(tag('pubDate') || tag('dc:date') || tag('updated') || tag('published'));
    return { source: source.id, from: source.name, kind: source.kind, title: tag('title').slice(0, 240), summary: (tag('description') || tag('summary')).slice(0, 300), link: safe(tag('link') || href), time: Number.isFinite(time) ? time : null };
  }).filter((i) => i.title && i.link);
}

/** Incidents of an Atlassian status page. */
export const parseStatus = (json, source) => (json?.incidents || []).slice(0, 30).map((i) => ({ source: source.id, from: source.name, kind: 'status', title: String(i.name || '').slice(0, 240), summary: `${i.impact || 'unknown'} impact, ${i.status || 'unknown'}`, link: safe(i.shortlink) || safe(`https://${new URL(source.url).host}/incidents/${i.id}`), time: Date.parse(i.created_at) || null, open: !['resolved', 'postmortem', 'completed'].includes(i.status) })).filter((i) => i.title && i.link);

/** DefiLlama hacks: the name, technique, amount and chains of each exploit. */
export const parseHacks = (list, source) => (Array.isArray(list) ? list : []).map((h) => ({ source: source.id, from: source.name, kind: 'hack', title: `${h.name}: ${h.technique || h.classification || 'exploit'}${h.amount ? `, ${Math.round(h.amount).toLocaleString('en-US')} USD` : ''}`, summary: (Array.isArray(h.chain) ? h.chain : []).join(', '), link: safe(h.source) || 'https://defillama.com/hacks', time: h.date ? h.date * 1000 : null, chains: Array.isArray(h.chain) ? h.chain : [] })).filter((i) => i.title && i.link);

/** The kind of an item, from its words, or the kind of its source. */
export const classify = (i) => (i.kind === 'status' ? 'status' : KINDS.find(([, re]) => re.test(`${i.title} ${i.summary}`))?.[0] ?? i.kind);

/** Words to look for: the watched symbols, their names, and any other word the user gave. */
export function watchWords(watch) {
  const list = String(watch || '').split(/[,;\s]+/).map((w) => w.trim()).filter(Boolean).slice(0, 30);
  if (list.some((w) => !/^[\p{L}\p{N}.\-]{2,30}$/u.test(w))) throw new Refused('watch must be coins or names with commas between, such as BTC,ETH,uniswap');
  return list.map((w) => { const coin = w.toUpperCase().replace(/(USDT|USDC)$/, ''); return { word: w, terms: [coin, ...(NAMES[coin] || [])].map((t) => t.toLowerCase()) }; });
}
const has = (text, term) => new RegExp(`(^|[^\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
export const matches = (item, words) => words.filter((w) => w.terms.some((t) => has(`${item.title} ${item.summary} ${(item.chains || []).join(' ')}`, t))).map((w) => w.word);

async function load(s) {
  const r = await fetch(s.url, { headers: { 'user-agent': 'ARX-Arena', accept: '*/*' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`${s.name} answered ${r.status}`);
  if (s.kind === 'status') return parseStatus(await r.json(), s);
  if (s.id === 'defillama') return parseHacks(await r.json(), s);
  return parseFeed(await r.text(), s).filter((i) => !s.only || s.only.test(`${i.title} ${i.summary}`));
}

const memory = new Map();
/** Intel of the last days, items about watched markets first. */
export async function intel({ watch = 'BTC,ETH,SOL,XRP,BNB', days, kind } = {}, env = process.env) {
  const d = days == null || days === '' ? 30 : Number(days), words = watchWords(watch);
  if (!Number.isFinite(d) || d < 1 || d > 90) throw new Refused('days must be from 1 to 90');
  if (kind && !['hack', 'scam', 'manipulation', 'enforcement', 'warning', 'status'].includes(kind)) throw new Refused('kind must be hack, scam, manipulation, enforcement, warning or status');
  const used = SOURCES.filter((s) => !s.optIn || env[s.optIn] === '1');
  const key = used.map((s) => s.id).join(), old = memory.get(key);
  if (!old || Date.now() >= old.until) memory.set(key, { until: Date.now() + 300000, value: Promise.allSettled(used.map(load)) });
  const all = await memory.get(key).value;
  if (!all.some((r) => r.status === 'fulfilled')) { memory.delete(key); throw new Error('No intel source answered'); }
  const since = Date.now() - d * 86400000;
  const items = all.flatMap((r) => r.value || []).filter((i) => i.time == null || i.time >= since || i.open).map((i) => ({ ...i, kind: classify(i), watching: matches(i, words) }))
    .filter((i) => !kind || i.kind === kind).sort((a, b) => (b.watching.length > 0) - (a.watching.length > 0) || (b.open === true) - (a.open === true) || (b.time || 0) - (a.time || 0)).slice(0, 80);
  return { watch: words.map((w) => w.word), days: d, items, alerts: items.filter((i) => i.watching.length || i.open).length, missing: used.filter((_, k) => all[k].status === 'rejected').map((s) => s.name), sources: used.map(({ id, name, terms }) => ({ id, name, terms })), off: SOURCES.filter((s) => !used.includes(s)).map(({ name, terms }) => ({ name, terms })) };
}
export const forget = () => memory.clear();
