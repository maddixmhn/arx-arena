import assert from 'node:assert/strict';
import test from 'node:test';
import { check, collector } from '../services/fair.mjs';
import { classify, forget, intel, matches, parseFeed, parseHacks, parseStatus, SOURCES, watchWords } from '../services/intel.mjs';

const now = Date.now(), day = 86400000, rfc = (t) => new Date(t).toUTCString();
const RSS = (items) => `<?xml version="1.0"?><rss><channel>${items.map(([t, l, d, s = '']) => `<item><title><![CDATA[${t}]]></title><link>${l}</link><pubDate>${rfc(d)}</pubDate><description>${s}</description></item>`).join('')}</channel></rss>`;
const feeds = {
  'rekt.news': RSS([['Bridge drained: Solana bridge exploit', 'https://rekt.news/a', now - day, 'Attackers stole funds'], ['Old story', 'https://rekt.news/old', now - 200 * day]]),
  'litigation-releases': RSS([['John Doe', 'https://www.sec.gov/lr-1', now - 2 * day]]),
  'pressreleases.rss': RSS([['SEC Charges Crypto Pump Scheme', 'https://www.sec.gov/p1', now - 3 * day], ['SEC Names New Director', 'https://www.sec.gov/p2', now - day]]),
  'bafin.de': RSS([['Warning: unauthorised crypto platform', 'https://www.bafin.de/w1', now - day]]),
};
const status = { incidents: [{ id: 'x1', name: 'Delayed ETH withdrawals', status: 'investigating', impact: 'minor', created_at: new Date(now - 60 * day).toISOString(), shortlink: 'https://stspg.io/x1' }, { id: 'x2', name: 'Login issue', status: 'resolved', impact: 'major', created_at: new Date(now - day).toISOString() }] };
const hacks = [{ date: Math.floor((now - day) / 1000), name: 'Example DEX', technique: 'Price oracle manipulation', amount: 2500000.4, chain: ['Ethereum'], source: 'https://rekt.news/ex' }];

function mock(t, { fail = [] } = {}) {
  forget();
  t.mock.method(globalThis, 'fetch', async (u) => {
    const url = String(u);
    if (fail.some((f) => url.includes(f))) return new Response('', { status: 503 });
    if (url.includes('status.')) return Response.json(status);
    if (url.includes('llama.fi')) return Response.json(hacks);
    const key = Object.keys(feeds).find((k) => url.includes(k));
    return key ? new Response(feeds[key]) : new Response('', { status: 404 });
  });
}

test('feeds, status pages and hacks are read into one shape, with unsafe links dropped', () => {
  const s = SOURCES.find((x) => x.id === 'rekt'), items = parseFeed(feeds['rekt.news'] + '<item><title>x</title><link>javascript:alert(1)</link></item>', s);
  assert.equal(items.length, 2); assert.equal(items[0].title, 'Bridge drained: Solana bridge exploit'); assert.equal(items[0].kind, 'hack');
  assert.equal(parseFeed('<feed><entry><title>A</title><link href="https://x.org/a"/><updated>2026-12-01T00:00:00Z</updated></entry></feed>', s)[0].link, 'https://x.org/a');
  const st = parseStatus(status, SOURCES.find((x) => x.id === 'kraken'));
  assert.equal(st[0].open, true); assert.equal(st[1].link, 'https://status.kraken.com/incidents/x2');
  assert.match(parseHacks(hacks, SOURCES.find((x) => x.id === 'defillama'))[0].title, /2,500,000 USD/);
});

test('items are sorted by kind from their words and tied to watched coins by name', () => {
  assert.equal(classify({ kind: 'enforcement', title: 'SEC Charges Crypto Pump Scheme', summary: '' }), 'manipulation');
  assert.equal(classify({ kind: 'enforcement', title: 'Ponzi operator ordered to pay', summary: '' }), 'scam');
  assert.equal(classify({ kind: 'status', title: 'Hack?', summary: '' }), 'status');
  const w = watchWords('BTC, ETHUSDT;uniswap');
  assert.deepEqual(matches({ title: 'Ethereum bridge hacked', summary: '' }, w), ['ETHUSDT']);
  assert.deepEqual(matches({ title: 'Abitcoinx token', summary: '' }, w), []);
  assert.deepEqual(matches({ title: 'Uniswap front-end phish', summary: '' }, w), ['uniswap']);
  assert.throws(() => watchWords('BTC,<script>'), /watch must be/);
});

test('intel puts watched items and open incidents first, and keeps DefiLlama off unless chosen', async (t) => {
  mock(t);
  const r = await intel({ watch: 'SOL', days: 30 }, {});
  assert.equal(r.items[0].title, 'Bridge drained: Solana bridge exploit'); assert.deepEqual(r.items[0].watching, ['SOL']);
  assert.ok(r.items.some((i) => i.title === 'Delayed ETH withdrawals' && i.open), 'an open incident stays, however old');
  assert.ok(!r.items.some((i) => i.title === 'Old story' || i.title === 'SEC Names New Director'));
  assert.ok(!r.items.some((i) => i.source === 'defillama')); assert.equal(r.off[0].name, 'DefiLlama hacks');
  assert.ok(r.missing.includes('CFTC enforcement'));
  const opted = await intel({ watch: 'ETH', kind: 'manipulation' }, { ARX_INTEL_DEFILLAMA: '1' });
  assert.equal(opted.items[0].source, 'defillama'); assert.ok(opted.items.every((i) => i.kind === 'manipulation'));
  await assert.rejects(intel({ days: 400 }, {}), /days must be/);
});

test('intel says so when no source answers', async (t) => {
  mock(t, { fail: ['http'] });
  await assert.rejects(intel({}, {}), /No intel source/);
});

/** Public Binance and OKX data for a calm market with one pulled wall. */
function market(t) {
  let snap = 0; const base = 64000, start = now - 499 * 300000;
  t.mock.method(globalThis, 'fetch', async (u) => {
    const url = new URL(u);
    if (url.pathname.endsWith('/klines')) return Response.json(Array.from({ length: Number(url.searchParams.get('limit')) }, (_, i) => [start + i * 300000, base, base * 1.001, base * 0.999, base * (1 + (i % 5) * 0.0001), 10]));
    if (url.pathname.endsWith('/depth')) {
      const bids = Array.from({ length: 100 }, (_, i) => [String(base - 1 - i), snap === 1 && i === 3 ? '90' : '1.5']), asks = Array.from({ length: 100 }, (_, i) => [String(base + 1 + i), '1.5']);
      snap++; return Response.json({ bids, asks });
    }
    if (url.pathname.endsWith('/trades')) return Response.json(Array.from({ length: 50 }, (_, i) => ({ id: i, price: String(base + 1), qty: '0.01', time: now - 100 + i, isBuyerMaker: false })));
    if (url.pathname.includes('funding-rate-history')) return Response.json({ data: Array.from({ length: 60 }, (_, i) => ({ fundingTime: String(now - i * 8 * 3600000), fundingRate: i ? '0.0001' : '0.002' })) });
    if (url.pathname.includes('open-interest-volume')) return Response.json({ data: Array.from({ length: 30 }, (_, i) => [String(now - i * 300000), '1000', '5']) });
    return new Response('', { status: 404 });
  });
}

test('fair play reads the book several times and warns of the pulled wall and the crowded longs', async (t) => {
  market(t);
  const r = await check({ symbol: 'BTCUSDT', frame: '5m', snapshots: 3 }, { gap: 0 });
  assert.equal(r.sources.book, 'binance'); assert.equal(r.sources.snapshots, 3);
  const by = Object.fromEntries(r.findings.map((f) => [f.kind, f]));
  assert.equal(by.spoofing.found, true); assert.equal(by.crowding.facts.crowded, 'long');
  assert.equal(r.findings.length, 7); assert.ok(r.level === 'high' || r.level === 'medium');
  await assert.rejects(check({ symbol: 'ETHUSDT', snapshots: 20 }), /snapshots must be/);
});

test('the collector address must be plain, so no key can ride in it', () => {
  assert.equal(collector(undefined), null);
  assert.equal(collector('http://localhost:4700/'), 'http://localhost:4700');
  assert.throws(() => collector('http://me:secret@host'), /plain/); assert.throws(() => collector('http://host/?key=1'), /plain/);
});

test('with a collector set, book, trades and bars come from it', async (t) => {
  const old = process.env.ARX_COLLECTOR_URL; process.env.ARX_COLLECTOR_URL = 'http://127.0.0.1:4700';
  t.after(() => { if (old == null) delete process.env.ARX_COLLECTOR_URL; else process.env.ARX_COLLECTOR_URL = old; });
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (u) => {
    const url = new URL(u); seen.push(url.host + url.pathname);
    if (url.host !== '127.0.0.1:4700') return new Response('', { status: 404 });
    if (url.pathname === '/book') return Response.json({ time: Date.now(), venue: 'GLBX.MDP3', symbol: 'ESH7', bids: Array.from({ length: 20 }, (_, i) => [6000 - i * 0.25, 10]), asks: Array.from({ length: 20 }, (_, i) => [6000.25 + i * 0.25, 10]) });
    if (url.pathname === '/trades') return Response.json({ trades: [{ time: Date.now(), price: 6000, size: 1, side: 'sell' }] });
    if (url.pathname === '/bars') return Response.json({ bars: Array.from({ length: 120 }, (_, i) => ({ time: i * 60000, open: 6000, high: 6001, low: 5999, close: 6000, volume: 100 })) });
    return new Response('', { status: 404 });
  });
  const r = await check({ symbol: 'ESH7', frame: '1m', snapshots: 2 }, { gap: 0 });
  assert.equal(r.sources.book, 'collector'); assert.equal(r.sources.bars, 120);
  assert.ok(seen.every((s) => s.startsWith('127.0.0.1:4700') || s.includes('yahoo')), 'only the collector and the price source are asked');
});
