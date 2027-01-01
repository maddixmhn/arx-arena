// Fair play for one market now: reads the book a few times, the latest trades, the bars, funding and
// open interest, and runs every detector of engine/fair.mjs on them.
// Crypto comes from public Binance and OKX data. When ARX_COLLECTOR_URL points at the collector service
// (collector/), book and trades come from it instead, so any venue it reads, CME futures from Databento
// included, gets the same checks. Keys stay with the collector; this side never sees one.
import { candles, FRAMES, market, Refused } from '../engine/data.mjs';
import { crowding, icebergs, pump, spoofing, stopRuns, verdict, walls, wash } from '../engine/fair.mjs';
import { book, trades } from '../engine/schema.mjs';

const memory = new Map(), pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (r.status === 400 || r.status === 404) throw new Refused('The source does not know this market');
  if (!r.ok) throw new Error(`The source answered ${r.status}`);
  return r.json();
}
const OKX = { '5m': '5m', '1h': '1H', '1d': '1D' };

/** The collector's address, if one is set. It must be a plain http(s) address without a key in it. */
export function collector(raw = process.env.ARX_COLLECTOR_URL) {
  if (!raw) return null;
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) throw new Error('ARX_COLLECTOR_URL must be a plain http(s) address');
  return u.href.replace(/\/+$/, '');
}

/** Each snapshot is read with the trades after it, and takes its time from them, so both use the exchange's clock. */
async function fromBinance(symbol, count, gap) {
  const books = [], seen = new Map();
  for (let i = 0; i < count; i++) {
    if (i) await pause(gap);
    const d = await get(`https://data-api.binance.vision/api/v3/depth?symbol=${symbol}&limit=100`);
    const t = await get(`https://data-api.binance.vision/api/v3/trades?symbol=${symbol}&limit=1000`);
    for (const x of t) seen.set(x.id, { time: x.time, price: x.price, size: x.qty, side: x.isBuyerMaker ? 'sell' : 'buy', id: x.id });
    books.push(book({ time: Math.max(0, ...t.map((x) => x.time)) || Date.now(), bids: d.bids, asks: d.asks }, 'binance', symbol));
  }
  return { books, trades: trades([...seen.values()]), source: 'binance' };
}

async function fromCollector(base, symbol, count, gap) {
  const books = [];
  for (let i = 0; i < count; i++) { if (i) await pause(gap); books.push(book(await get(`${base}/book?symbol=${encodeURIComponent(symbol)}`))); }
  return { books, trades: trades((await get(`${base}/trades?symbol=${encodeURIComponent(symbol)}&limit=1000`)).trades), source: 'collector' };
}

/** Funding and open interest of the coin's perpetual swap on OKX, oldest first. */
async function derivatives(coin, frame) {
  const [f, o] = await Promise.allSettled([
    get(`https://www.okx.com/api/v5/public/funding-rate-history?instId=${coin}-USDT-SWAP&limit=100`),
    get(`https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-volume?ccy=${coin}&period=${OKX[frame] || '1H'}`),
  ]);
  return {
    funding: f.value ? f.value.data.map((x) => ({ time: +x.fundingTime, rate: +x.fundingRate })).filter((x) => Number.isFinite(x.rate)).reverse() : [],
    oi: o.value ? o.value.data.map((x) => ({ time: +x[0], value: +x[1] })).filter((x) => x.value > 0).reverse() : [],
    aligned: Boolean(OKX[frame]),
  };
}

/** Every fair-play check on one market. gap is the wait between two book snapshots, in ms. */
export async function check({ symbol = 'BTCUSDT', frame = '5m', snapshots } = {}, { gap = 1500 } = {}) {
  const m = market(symbol), count = snapshots == null || snapshots === '' ? 4 : Number(snapshots);
  if (!Object.hasOwn(FRAMES, frame) || frame === '1y') throw new Refused('frame must be one of 1s, 1m, 5m, 15m, 1h, 4h, 1d, 1w, 1mo');
  if (!Number.isInteger(count) || count < 1 || count > 8) throw new Refused('snapshots must be from 1 to 8');
  const key = `${m.symbol}:${frame}:${count}`, old = memory.get(key);
  if (old && Date.now() < old.until) return old.value;
  const value = (async () => {
    const base = collector(), crypto = m.source === 'binance', coin = m.symbol.replace(/(USDT|USDC|BTC)$/, ''), missing = [];
    const [bars, flow, deriv] = await Promise.all([
      candles(m.symbol, frame, { count: 500 }).then((c) => c.bars).catch(async (e) => {
        if (base) try { return (await get(`${base}/bars?symbol=${encodeURIComponent(m.symbol)}&frame=${encodeURIComponent(frame)}&limit=500`)).bars; } catch { /* the collector may not know it either */ }
        if (e instanceof Refused && !base) throw e; missing.push('bars'); return [];
      }),
      base ? fromCollector(base, m.symbol, count, gap).catch(() => { missing.push('collector'); return null; }) : crypto ? fromBinance(m.symbol, count, gap).catch(() => { missing.push('book'); return null; }) : null,
      crypto ? derivatives(coin, frame).catch(() => null) : null,
    ]);
    if (!flow && !base && !crypto) missing.push('book (only crypto, or markets the collector serves)');
    if (crypto && !deriv?.funding.length) missing.push('funding');
    const findings = [];
    if (flow) findings.push(walls(flow.books.at(-1)), spoofing(flow.books, flow.trades), icebergs(flow.books, flow.trades), wash(flow.trades));
    if (bars.length) findings.push(pump(bars), stopRuns(bars, deriv?.aligned ? deriv.oi : []));
    if (deriv) findings.push(crowding(deriv.funding, deriv.oi, bars));
    if (!findings.length) throw new Error('No source answered');
    return { market: m, frame, time: Date.now(), ...verdict(findings), sources: { book: flow?.source ?? null, snapshots: flow?.books.length ?? 0, trades: flow?.trades.length ?? 0, bars: bars.length, funding: deriv?.funding.length ?? 0, openInterest: deriv?.oi.length ?? 0 }, missing };
  })();
  memory.set(key, { until: Date.now() + 10000, value }); if (memory.size > 100) memory.delete(memory.keys().next().value);
  try { return await value; } catch (e) { memory.delete(key); throw e; }
}
