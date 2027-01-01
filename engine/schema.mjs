// One shape for market data from every source. It follows Databento's DBN schemas, so the same
// detectors read crypto books from Binance or CCXT, replays from Tardis and CME futures from Databento.
//   book  = mbp-N:  { time, venue, symbol, bids: [[price, size]] best first, asks: [[price, size]] best first }
//   trade = trades: { time, price, size, side: 'buy' | 'sell' | null (the side that took), id }
//   order = mbo:    { time, action: add | cancel | modify | trade | fill | clear, side: bid | ask | null, price, size, order }
//   bar   = ohlcv:  { time, open, high, low, close, volume }
// Times are milliseconds since 1970, UTC. The Python collector in collector/ writes the same fields.
import { Refused } from './data.mjs';

const real = (x) => typeof x === 'number' && Number.isFinite(x);
const level = (l) => (Array.isArray(l) ? [Number(l[0]), Number(l[1])] : [Number(l?.price), Number(l?.size ?? l?.amount)]);
const side = (s) => { const x = String(s ?? '').toLowerCase(); return x === 'buy' || x === 'b' || x === 'bid' ? 'buy' : x === 'sell' || x === 'a' || x === 'ask' || x === 's' ? 'sell' : null; };
export const ACTIONS = { A: 'add', C: 'cancel', M: 'modify', T: 'trade', F: 'fill', R: 'clear' };

/** A book with levels that are numbers, best first, and no crossed or empty levels. */
export function book(b, venue = b?.venue ?? null, symbol = b?.symbol ?? null) {
  const clean = (ls, down) => (ls || []).map(level).filter(([p, q]) => real(p) && real(q) && p > 0 && q > 0).sort((x, y) => (down ? y[0] - x[0] : x[0] - y[0]));
  const bids = clean(b?.bids, true), asks = clean(b?.asks, false), time = Number(b?.time);
  if (!real(time)) throw new Refused('A book needs its time');
  if (!bids.length || !asks.length) throw new Refused('The order book is empty');
  if (bids[0][0] >= asks[0][0]) throw new Refused('The order book is crossed');
  return { time, venue, symbol, bids, asks };
}

/** Trades, oldest first, with the side that took when the source knows it. */
export function trades(list) {
  return (list || []).map((t) => ({ time: Number(t.time), price: Number(t.price), size: Number(t.size ?? t.amount ?? t.qty), side: side(t.side), id: t.id == null ? null : String(t.id) }))
    .filter((t) => real(t.time) && real(t.price) && real(t.size) && t.price > 0 && t.size > 0).sort((a, b) => a.time - b.time);
}

/** One order event of a market-by-order feed, with Databento's one-letter actions and sides read too. */
export function order(e) {
  const action = ACTIONS[e?.action] ?? (Object.values(ACTIONS).includes(e?.action) ? e.action : null), s = side(e?.side);
  if (!action) throw new Refused('Unknown order action');
  return { time: Number(e.time), action, side: s === 'buy' ? 'bid' : s === 'sell' ? 'ask' : null, price: Number(e.price), size: Number(e.size), order: e.order == null ? null : String(e.order) };
}

export const mid = (b) => (b.bids[0][0] + b.asks[0][0]) / 2;
