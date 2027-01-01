// Fair play: signs that large traders are bending a market against small ones.
// Each detector reads data in the shapes of schema.mjs and answers the same way:
//   { kind, name, found, confidence 0..1, level: none | low | medium | high, why, counter, facts, limits }
// A finding is a warning with a confidence, never proof. Public books hide who placed an order, so no
// detector can say who did it or that it was meant. Nothing here reads the network or the clock.
import { mid } from './schema.mjs';

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const sum = (a) => a.reduce((s, x) => s + x, 0);
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const sd = (a) => { if (a.length < 2) return 0; const m = sum(a) / a.length; return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1)); };
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const num = (x) => (Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en-US') : Number(x.toPrecision(4)).toString());
export const grade = (c) => (c >= 0.65 ? 'high' : c >= 0.35 ? 'medium' : c > 0.1 ? 'low' : 'none');

function answer(kind, name, confidence, why, counter, facts, limits) {
  const c = Number(clamp(confidence).toFixed(2));
  return { kind, name, found: c >= 0.35, confidence: c, level: grade(c), why, counter, facts, limits };
}
const short = (kind, name, why, limits) => answer(kind, name, 0, why, null, { enough: false }, limits);

/** Levels of one side of a book within a share of the middle price, as [price, size, value]. */
const near = (levels, m, band) => levels.filter(([p]) => Math.abs(p / m - 1) <= band + 1e-12).map(([p, q]) => [p, q, p * q]);

/** Very large resting orders close to the price, and how lopsided the book is. */
export function walls(b, { band = 0.02, times = 8 } = {}) {
  const limits = 'A wall is a large order anyone can see. It may be real interest, or a lure that is pulled before price reaches it.';
  const m = mid(b), bids = near(b.bids, m, band), asks = near(b.asks, m, band), all = [...bids, ...asks];
  if (all.length < 10) return short('walls', 'Whale walls', 'The book is too thin near the price to judge walls.', limits);
  const usual = median(all.map((l) => l[2])), depth = { buy: sum(bids.map((l) => l[2])), sell: sum(asks.map((l) => l[2])) };
  const found = [...bids.map((l) => ['buy', ...l]), ...asks.map((l) => ['sell', ...l])]
    .map(([s, p, q, v]) => ({ side: s, price: p, size: q, value: v, times: v / usual, share: v / depth[s], distance: p / m - 1 }))
    .filter((w) => w.times >= times && w.share >= 0.05).sort((x, y) => y.times - x.times).slice(0, 5);
  const tilt = (depth.buy - depth.sell) / (depth.buy + depth.sell);
  if (!found.length) return answer('walls', 'Whale walls', Math.abs(tilt) > 0.6 ? 0.2 : 0, `No single order near the price is ${times} times the usual size. The book leans ${tilt > 0 ? 'to buyers' : 'to sellers'} by ${pct(Math.abs(tilt), 0)}.`, null, { tilt, usual, walls: [] }, limits);
  const top = found[0], conf = clamp(0.25 + Math.log(top.times / times) / Math.log(8) * 0.5 + top.share * 0.5);
  const why = `A ${top.side} wall of ${num(top.size)} at ${num(top.price)} sits ${pct(Math.abs(top.distance), 2)} ${top.distance < 0 ? 'below' : 'above'} the price. It is ${top.times.toFixed(0)} times the usual level and ${pct(top.share, 0)} of the ${top.side} side near the price.${found.length > 1 ? ` There are ${found.length} such walls.` : ''}`;
  return answer('walls', 'Whale walls', conf, why, 'Do not take a wall as a floor or a ceiling. Watch whether trades really hit it; if it moves away as price comes, treat it as bait.', { tilt, usual, walls: found }, limits);
}

/** Matches levels of two books by price. */
const sizeAt = (levels, p) => levels.find((l) => l[0] === p)?.[1] ?? 0;
/** Volume traded at a resting order's price or through it, between two times. */
const filled = (ts, side, p, t0, t1) => sum(ts.filter((t) => t.time > t0 && t.time <= t1 && (side === 'buy' ? t.price <= p : t.price >= p) && t.side !== (side === 'buy' ? 'buy' : 'sell')).map((t) => t.size));

/**
 * Spoofing and layering: large orders that appear near the price and are pulled before trades reach them.
 * books: snapshots oldest first. ts: trades over the same time.
 */
export function spoofing(books, ts, { band = 0.02, times = 6, within = 4 } = {}) {
  const limits = 'From snapshots of the visible book only. A large order can be pulled for honest reasons; only the venue knows who placed it.';
  if (books.length < 3) return short('spoofing', 'Spoofing and layering', 'At least three snapshots of the book are needed.', limits);
  if (!ts.length || ts[0].time > books.at(-2).time) return short('spoofing', 'Spoofing and layering', 'The trades do not reach back over the snapshots, so a pulled order cannot be told from a filled one.', limits);
  const events = [], covered = books.filter((b) => b.time >= ts[0].time).length;
  for (let i = 1; i < books.length - 1; i++) {
    const b = books[i], m = mid(b), prev = books[i - 1];
    if (b.time < ts[0].time) continue;
    for (const s of ['buy', 'sell']) {
      const key = s === 'buy' ? 'bids' : 'asks', lv = near(b[key], m, band), usual = median(near(b[key], m, band * 2).map((l) => l[1]));
      const fresh = lv.filter(([p, q]) => usual > 0 && q >= times * usual && q > 3 * sizeAt(prev[key], p));
      for (const [p, q] of fresh) {
        for (let j = i + 1; j < Math.min(books.length, i + 1 + within); j++) {
          const left = sizeAt(books[j][key], p), gone = q - left;
          if (left > 0.25 * q) continue;
          const hit = filled(ts, s, p, b.time, books[j].time);
          if (hit < 0.1 * gone) events.push({ side: s, price: p, size: q, times: q / usual, seen: b.time, pulled: books[j].time, traded: hit, distance: p / m - 1 });
          break;
        }
      }
    }
  }
  const layered = new Map(); for (const e of events) { const k = `${e.side}:${e.seen}`; layered.set(k, (layered.get(k) || 0) + 1); }
  const layers = [...layered.values()].filter((n) => n >= 3).length, n = events.length;
  if (!n) return answer('spoofing', 'Spoofing and layering', 0, `Over ${books.length} snapshots no large order near the price was pulled before it traded.`, null, { snapshots: books.length, covered, events: [] }, limits);
  const ratio = median(events.map((e) => e.times)), conf = clamp(1 - Math.exp(-(n + 2 * layers) / 2)) * clamp(0.5 + Math.log(ratio / times) / Math.log(4) * 0.5, 0.5, 1);
  const top = events.sort((a, b) => b.times - a.times)[0];
  const why = `${n} large ${n === 1 ? 'order was' : 'orders were'} placed near the price and pulled before trades reached ${n === 1 ? 'it' : 'them'}${layers ? `, ${layers} time${layers > 1 ? 's' : ''} as a stack of three or more on one side (layering)` : ''}. The largest: ${top.side === 'buy' ? 'a bid' : 'an offer'} of ${num(top.size)} at ${num(top.price)}, ${top.times.toFixed(0)} times the usual level.`;
  return answer('spoofing', 'Spoofing and layering', conf, why, 'Do not follow the side that shows the big orders. Orders that vanish were not going to trade; decide on trades that happened.', { snapshots: books.length, covered, layers, events: events.slice(0, 10) }, limits);
}

/** Hidden size: more trades at a price than the book showed there, while the order keeps coming back. */
export function icebergs(books, ts, { band = 0.01, more = 1.5 } = {}) {
  const limits = 'Some venues refill orders on their own; a refill can also be many small traders at one price.';
  if (books.length < 2 || !ts.length) return short('icebergs', 'Hidden large orders', 'Book snapshots and trades over the same time are needed.', limits);
  const seen = [];
  for (let i = 0; i < books.length - 1; i++) {
    const a = books[i], b = books[i + 1], m = mid(a);
    if (a.time < ts[0].time) continue;
    for (const s of ['buy', 'sell']) {
      const key = s === 'buy' ? 'bids' : 'asks';
      for (const [p, q] of near(a[key], m, band)) {
        const at = sum(ts.filter((t) => t.time > a.time && t.time <= b.time && t.price === p && t.side !== s).map((t) => t.size)), after = sizeAt(b[key], p);
        if (at >= more * q && after >= 0.5 * q) seen.push({ side: s, price: p, shown: q, traded: at, times: at / q, from: a.time, to: b.time });
      }
    }
  }
  if (!seen.length) return answer('icebergs', 'Hidden large orders', 0, 'No price traded much more than the book showed while its order stayed.', null, { events: [] }, limits);
  const top = seen.sort((x, y) => y.traded - x.traded)[0], conf = clamp(0.2 + seen.length * 0.15 + Math.log(top.times) * 0.2);
  const why = `At ${num(top.price)} ${num(top.traded)} traded against ${top.side === 'buy' ? 'a bid' : 'an offer'} that showed only ${num(top.shown)}, and it was still there after. A hidden ${top.side === 'buy' ? 'buyer' : 'seller'} is likely.${seen.length > 1 ? ` Seen ${seen.length} times.` : ''}`;
  return answer('icebergs', 'Hidden large orders', conf, why, `A hidden ${top.side === 'buy' ? 'buyer can hold the price up' : 'seller can hold the price down'} longer than the book suggests. Do not size a trade on the visible book alone.`, { events: seen.slice(0, 10) }, limits);
}

const BENFORD = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => Math.log10(1 + 1 / d));
const first = (x) => { const s = x.toExponential(); return Number(s[0]); };

/**
 * Wash trading: trades a venue or a trader makes with itself to fake volume.
 * Two tests from published research: sizes that break Benford's law, and pairs of trades of the same
 * size, back to back from opposite sides, far more often than chance.
 */
export function wash(ts, { pairGap = 1000 } = {}) {
  const limits = 'Tests the whole flow of one venue. Large regulated venues rarely show it; a pass does not clear every trader on it.';
  if (ts.length < 200) return short('wash', 'Wash trading', 'At least 200 trades are needed.', limits);
  const counts = Array(9).fill(0); for (const t of ts) counts[first(t.size) - 1]++;
  const mad = sum(counts.map((c, i) => Math.abs(c / ts.length - BENFORD[i]))) / 9;
  let pairs = 0; for (let i = 1; i < ts.length; i++) { const a = ts[i - 1], b = ts[i]; if (b.time - a.time <= pairGap && a.size === b.size && a.side && b.side && a.side !== b.side && Math.abs(b.price / a.price - 1) < 1e-4) pairs++; }
  const freq = new Map(); for (const t of ts) freq.set(t.size, (freq.get(t.size) || 0) + 1);
  const chance = sum([...freq.values()].map((c) => (c / ts.length) ** 2)) * 0.5 * (ts.length - 1), excess = pairs / Math.max(chance, 1);
  const s1 = clamp((mad - 0.015) / 0.03), s2 = pairs >= 5 ? clamp((excess - 2) / 8) : 0, conf = 1 - (1 - 0.6 * s1) * (1 - s2);
  const parts = [`Sizes ${mad > 0.015 ? 'break' : 'follow'} Benford's law (mean gap ${mad.toFixed(3)}; above 0.015 is unusual).`, `${pairs} back-to-back pairs of equal size from opposite sides, against about ${chance.toFixed(1)} by chance.`];
  return answer('wash', 'Wash trading', conf, parts.join(' '), conf >= 0.35 ? 'Volume here may be inflated. Judge liquidity by the book and by other venues, not by the volume figure.' : null, { trades: ts.length, benfordGap: mad, pairs, chance, excess }, limits);
}

/** Pump and dump: a fast rise on a burst of volume, often followed by a fall that gives it back. */
export function pump(bars, { base = 48, within = 12, rise = 0.08, volume = 4, after = 24 } = {}) {
  const limits = 'Price and volume only. A real piece of news can move a market the same way; check the news tool.';
  if (bars.length < base + within + 2) return short('pump', 'Pump and dump', `At least ${base + within + 2} bars are needed.`, limits);
  const r = bars.map((b, i) => (i ? Math.log(b.close / bars[i - 1].close) : 0)), events = [];
  for (let i = base + within; i < bars.length; i++) {
    for (let k = 1; k <= within; k++) {
      const s = i - k, move = bars[i].close / bars[s].close - 1, back = bars.slice(s - base, s), usualVol = median(back.map((b) => b.volume)), spread = sd(r.slice(s - base + 1, s + 1));
      const burst = sum(bars.slice(s + 1, i + 1).map((b) => b.volume)) / (k * (usualVol || Infinity));
      if (move >= rise && burst >= volume && move >= 4 * spread * Math.sqrt(k)) {
        const end = Math.min(bars.length, i + 1 + after), peak = Math.max(...bars.slice(s, end).map((b) => b.high)), at = s + bars.slice(s, end).findIndex((b) => b.high === peak);
        const low = Math.min(...bars.slice(at, end).map((b) => b.low)), giveBack = (peak - low) / (peak - bars[s].close);
        if (!events.length || s > events.at(-1).peakAt) events.push({ start: bars[s].time, top: bars[i].time, peakAt: at, rise: peak / bars[s].close - 1, volume: burst, giveBack: clamp(giveBack, 0, 2), dumped: giveBack >= 0.5 && at < end - 1 });
        break;
      }
    }
  }
  if (!events.length) return answer('pump', 'Pump and dump', 0, `No rise of ${pct(rise, 0)} or more on ${volume} times the usual volume in the last ${bars.length} bars.`, null, { events: [] }, limits);
  const last = events.at(-1), fresh = last.peakAt >= bars.length - after, conf = clamp((fresh ? 0.35 : 0.15) + Math.log(last.volume / volume) * 0.25 + (last.dumped ? 0.25 : 0) + clamp(last.rise - rise) * 0.5);
  const why = `${last.dumped ? 'A pump and dump' : 'A pump'}: price rose ${pct(last.rise)} on ${last.volume.toFixed(0)} times the usual volume${last.dumped ? `, then gave back ${pct(Math.min(1, last.giveBack), 0)} of the rise` : ''}.${fresh ? ' It is recent.' : ' It is older than the last few bars.'}${events.length > 1 ? ` ${events.length} such bursts in this window.` : ''}`;
  return answer('pump', 'Pump and dump', conf, why, last.dumped ? 'Whoever sold the top was paid by late buyers. After such a burst, spreads widen and falls come fast.' : 'Buying after a burst like this pays the early sellers. Wait until volume is back to usual.', { events: events.slice(-5).map(({ peakAt, ...e }) => e) }, limits);
}

/** The average true range of the bars before i. */
const range = (bars, i, n = 14) => median(bars.slice(Math.max(1, i - n), i).map((b, k, a) => { const p = bars[i - a.length + k - 1]; return Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)); }));

/**
 * Stop runs and liquidation hunts: a spike through an obvious high or low, on high volume, that closes
 * back inside. oi: optional open interest, { time, value }, to see positions closed by force.
 */
export function stopRuns(bars, oi = [], { look = 20, wick = 1.2, volume = 1.5, recent = 50 } = {}) {
  const limits = 'Where the stops sit is a guess from obvious highs and lows. A spike can also be one large honest order.';
  if (bars.length < look + 15) return short('stops', 'Stop runs and liquidation hunts', `At least ${look + 15} bars are needed.`, limits);
  const interest = new Map(oi.map((o) => [o.time, o.value])), events = [];
  for (let i = Math.max(look + 14, bars.length - recent); i < bars.length; i++) {
    const b = bars[i], back = bars.slice(i - look, i), hi = Math.max(...back.map((x) => x.high)), lo = Math.min(...back.map((x) => x.low)), atr = range(bars, i) || b.high - b.low, usual = median(back.map((x) => x.volume)) || Infinity;
    const before = interest.get(bars[i - 1].time), now = interest.get(b.time), drop = before && now ? 1 - now / before : null;
    if (b.high > hi && b.close < hi && b.high - Math.max(b.open, b.close) >= wick * atr && b.volume >= volume * usual) events.push({ time: b.time, side: 'up', level: hi, reach: b.high, wick: (b.high - Math.max(b.open, b.close)) / atr, volume: b.volume / usual, oiDrop: drop });
    if (b.low < lo && b.close > lo && Math.min(b.open, b.close) - b.low >= wick * atr && b.volume >= volume * usual) events.push({ time: b.time, side: 'down', level: lo, reach: b.low, wick: (Math.min(b.open, b.close) - b.low) / atr, volume: b.volume / usual, oiDrop: drop });
  }
  if (!events.length) return answer('stops', 'Stop runs and liquidation hunts', 0, `No spike through a ${look}-bar high or low that closed back inside, in the last ${recent} bars.`, null, { events: [] }, limits);
  const last = events.at(-1), age = bars.length - 1 - bars.findIndex((b) => b.time === last.time), forced = last.oiDrop != null && last.oiDrop >= 0.02;
  const conf = clamp(0.2 + Math.log(last.wick / wick) * 0.3 + Math.log(last.volume / volume) * 0.2 + (forced ? 0.3 : 0) + (age < 5 ? 0.1 : 0));
  const why = `${age === 0 ? 'The last bar' : `${age} bar${age > 1 ? 's' : ''} ago a bar`} ran ${last.side === 'up' ? 'above the high' : 'below the low'} of ${num(last.level)} to ${num(last.reach)} on ${last.volume.toFixed(1)} times the usual volume and closed back inside.${forced ? ` Open interest fell ${pct(last.oiDrop)} on that bar: positions were closed by force.` : ''}${events.length > 1 ? ` ${events.length} such runs in the last ${recent} bars.` : ''}`;
  return answer('stops', 'Stop runs and liquidation hunts', conf, why, 'Stops just past an obvious high or low are the ones hunted. Give a stop room beyond the crowd, or trade smaller.', { events: events.slice(-5) }, limits);
}

/**
 * Crowded positions: funding and open interest far from usual. The side that is crowded pays, and a
 * small push can force it out in a chain (a squeeze). funding: [{ time, rate }] per period, oldest first.
 */
export function crowding(funding = [], oi = [], bars = [], { extreme = 0.0005, z = 2.5, build = 0.1 } = {}) {
  const limits = 'Funding and open interest are from one venue. They show crowding, not who will move the price.';
  if (funding.length < 20 && oi.length < 20) return short('crowding', 'Crowded positions', 'Funding or open interest history is needed.', limits);
  const parts = [], facts = {}; let conf = 0, side = null;
  if (funding.length >= 20) {
    const rates = funding.map((f) => f.rate), now = rates.at(-1), past = rates.slice(0, -1), spread = Math.max(sd(past), extreme / 4), score = (now - sum(past) / past.length) / spread;
    Object.assign(facts, { funding: now, fundingZ: score });
    const c = clamp(Math.max((Math.abs(score) - z) / 3 + 0.35, Math.abs(now) >= extreme ? 0.4 + (Math.abs(now) / extreme - 1) * 0.2 : 0));
    if (c >= 0.35) { side = now > 0 ? 'long' : 'short'; parts.push(`Funding is ${pct(now, 3)} a period, ${Math.abs(score).toFixed(1)} times its usual spread from normal: ${now > 0 ? 'buyers pay sellers to stay long' : 'sellers pay buyers to stay short'}.`); }
    conf = Math.max(conf, c);
  }
  if (oi.length >= 20) {
    const n = Math.min(24, oi.length - 1), grew = oi.at(-1).value / oi.at(-1 - n).value - 1, start = bars.findLast?.((b) => b.time <= oi.at(-1 - n).time) ?? null, moved = start && bars.length ? bars.at(-1).close / start.close - 1 : null;
    Object.assign(facts, { oiChange: grew, priceChange: moved, over: n });
    if (grew >= build && moved != null && Math.abs(moved) < 0.02) { conf = Math.max(conf, clamp(0.35 + (grew - build) * 2)); parts.push(`Open interest grew ${pct(grew)} over the last ${n} readings while the price moved only ${pct(moved)}: positions are piling up.`); }
  }
  if (!parts.length) return answer('crowding', 'Crowded positions', conf, 'Funding and open interest are within their usual range.', null, facts, limits);
  return answer('crowding', 'Crowded positions', conf, parts.join(' '), side ? `If the price turns against the crowded ${side} side, forced closing can make the move fast. Keep leverage low.` : 'When positions pile up without a move, the break tends to be sharp. Keep leverage low.', { ...facts, crowded: side }, limits);
}

/** All findings in one verdict, strongest first. */
export function verdict(findings) {
  const sorted = [...findings].sort((a, b) => b.confidence - a.confidence), top = sorted[0], warn = sorted.filter((f) => f.found);
  const summary = !warn.length ? 'No strong sign of a trick in this data right now.' : `${warn.length} warning${warn.length > 1 ? 's' : ''}. Strongest: ${top.name.toLowerCase()}, ${top.level} confidence. ${top.why}`;
  return { level: warn.length ? top.level : 'none', summary, findings: sorted, note: 'Warnings with a confidence, not proof and not advice. They come from public data, which does not show who placed an order.' };
}
