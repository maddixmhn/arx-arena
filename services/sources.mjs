// Public sources beside prices: news, calendar, options, funding, order book, rates, economy, positions, mood.
import { Refused } from '../engine/data.mjs';

const memory = new Map();
/** Keeps an answer for some seconds, so that many screens make one request. */
async function keep(key, seconds, load) {
  const old = memory.get(key), now = Date.now();
  if (old && now < old.until) return old.value;
  const value = load(); memory.set(key, { until: now + seconds * 1000, value }); if (memory.size > 300) memory.delete(memory.keys().next().value);
  try { return await value; } catch (e) { memory.delete(key); throw e; }
}
async function get(url, type = 'json') {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0', accept: '*/*' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`The source answered ${r.status}`);
  return r[type]();
}

const FEEDS = {
  markets: [['MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'], ['CNBC', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114'], ['Yahoo Finance', 'https://finance.yahoo.com/news/rssindex']],
  crypto: [['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'], ['Cointelegraph', 'https://cointelegraph.com/rss'], ['Decrypt', 'https://decrypt.co/feed']],
  economy: [['Federal Reserve', 'https://www.federalreserve.gov/feeds/press_all.xml'], ['ECB', 'https://www.ecb.europa.eu/rss/press.html'], ['BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml']],
  iran: [['BBC Persian', 'https://feeds.bbci.co.uk/persian/business/rss.xml'], ['Tejarat News', 'https://tejaratnews.com/feed'], ['Donya-e-Eqtesad', 'https://donya-e-eqtesad.com/fa/rss/allnews']],
};
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s) => (s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; }).replace(/&(\w+);/g, (m, n) => NAMED[n] ?? m).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
export function readFeed(xml, source) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, 25).map(([x]) => {
    const tag = (n) => plain(x.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1]), time = Date.parse(tag('pubDate') || tag('dc:date'));
    return { title: tag('title').slice(0, 220), link: tag('link'), time: Number.isFinite(time) ? time : null, source };
  }).filter((n) => n.title && /^https?:\/\//.test(n.link));
}
export async function news(topic = 'markets') {
  if (!Object.hasOwn(FEEDS, topic)) throw new Refused(`topic must be one of ${Object.keys(FEEDS).join(', ')}`);
  return keep(`news:${topic}`, 300, async () => {
    const all = await Promise.allSettled(FEEDS[topic].map(async ([s, u]) => readFeed(await get(u, 'text'), s))), items = all.flatMap((r) => r.value || []);
    if (!items.length) throw new Error('No news source answered');
    return { topic, items: items.sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 50), missing: FEEDS[topic].filter((_, i) => all[i].status === 'rejected').map(([s]) => s) };
  });
}

export const calendar = () => keep('calendar', 1800, async () => ({ events: (await get('https://nfs.faireconomy.media/ff_calendar_thisweek.json')).map((e) => ({ time: Date.parse(e.date), currency: e.country, title: e.title, impact: e.impact, forecast: e.forecast, previous: e.previous })) }));

const coin = (s) => { const c = String(s || 'BTC').toUpperCase().replace(/USDT$/, ''); if (!/^[A-Z0-9]{2,10}$/.test(c)) throw new Refused('Unknown coin'); return c; };
/** Options of one expiry around the price, with the volatility the market expects. */
export async function options(asset) {
  const c = coin(asset); if (!['BTC', 'ETH'].includes(c)) throw new Refused('Options are here for BTC and ETH only');
  return keep(`options:${c}`, 60, async () => {
    const rows = (await get(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${c}&kind=option`)).result.map((r) => { const [, day, strike, kind] = r.instrument_name.split('-'); return { day, time: Date.parse(`${day.replace(/^(\d+)([A-Z]+)(\d+)$/, '$1 $2 20$3')} 08:00 UTC`), strike: +strike, kind, iv: r.mark_iv, open: r.open_interest, volume: r.volume, price: r.mark_price, under: r.underlying_price }; });
    const calls = rows.filter((r) => r.kind === 'C').reduce((a, r) => a + r.open, 0), puts = rows.filter((r) => r.kind === 'P').reduce((a, r) => a + r.open, 0);
    const expiries = [...new Map(rows.map((r) => [r.day, r.time]))].sort((a, b) => a[1] - b[1]).map(([day, time]) => {
      const l = rows.filter((r) => r.day === day), under = l[0].under, near = l.reduce((a, r) => (Math.abs(r.strike - under) < Math.abs(a.strike - under) ? r : a));
      const pain = [...new Set(l.map((r) => r.strike))].map((k) => [k, l.reduce((a, r) => a + r.open * Math.max(0, r.kind === 'C' ? k - r.strike : r.strike - k), 0)]).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
      return { day, time, under, iv: near.iv, open: l.reduce((a, r) => a + r.open, 0), maxPain: pain, smile: l.filter((r) => (r.kind === 'C' ? r.strike >= under : r.strike < under) && r.strike > under * 0.6 && r.strike < under * 1.6).sort((a, b) => a.strike - b.strike).map((r) => [r.strike, r.iv]) };
    });
    return { asset: c, putCall: puts / calls, expiries };
  });
}

export async function funding() {
  return keep('funding', 60, async () => {
    const all = await Promise.allSettled(['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB'].map(async (c) => { const f = (await get(`https://www.okx.com/api/v5/public/funding-rate?instId=${c}-USDT-SWAP`)).data[0]; return { coin: c, rate: +f.fundingRate, next: +f.fundingTime }; }));
    const rows = all.filter((r) => r.value).map((r) => r.value); if (!rows.length) throw new Error('No answer'); return { rows };
  });
}
export async function book(asset) {
  const c = coin(asset);
  return keep(`book:${c}`, 2, async () => { const d = await get(`https://data-api.binance.vision/api/v3/depth?symbol=${c}USDT&limit=20`), n = (l) => l.map(([p, q]) => [+p, +q]); return { asset: c, bids: n(d.bids), asks: n(d.asks) }; });
}

export const mood = () => keep('mood', 1800, async () => {
  const [f, g] = await Promise.all([get('https://api.alternative.me/fng/?limit=30'), get('https://api.coingecko.com/api/v3/global').catch(() => null)]);
  return { fear: f.data.map((d) => ({ time: d.timestamp * 1000, value: +d.value, name: d.value_classification })), ...(g && { cryptoValue: g.data.total_market_cap.usd, bitcoinShare: g.data.market_cap_percentage.btc / 100, change: g.data.market_cap_change_percentage_24h_usd / 100 }) };
});

export const rates = () => keep('rates', 3600, async () => {
  const y = new Date().getUTCFullYear(), load = async (year) => (await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`, 'text')).trim().split('\n').map((l) => l.replace(/"/g, '').split(','));
  let t = await load(y); if (t.length < 2) t = await load(y - 1);
  const day = (r) => ({ date: r[0], points: t[0].slice(1).map((name, i) => [name, r[i + 1] === '' ? null : +r[i + 1]]).filter(([, v]) => v != null) });
  return { now: day(t[1]), monthAgo: day(t[Math.min(22, t.length - 1)]) };
});

const SERIES = { inflation: 'FP.CPI.TOTL.ZG', growth: 'NY.GDP.MKTP.KD.ZG', unemployment: 'SL.UEM.TOTL.ZS', debt: 'GC.DOD.TOTL.GD.ZS' };
export async function economy(what = 'inflation', countries = 'IR;US;DE;CN;TR;GB') {
  if (!Object.hasOwn(SERIES, what)) throw new Refused(`what must be one of ${Object.keys(SERIES).join(', ')}`);
  if (!/^[A-Z]{2}(;[A-Z]{2}){0,11}$/.test(countries)) throw new Refused('countries must be codes such as IR;US;DE');
  return keep(`economy:${what}:${countries}`, 86400, async () => {
    const [, rows] = await get(`https://api.worldbank.org/v2/country/${countries}/indicator/${SERIES[what]}?format=json&per_page=800&date=2000:${new Date().getUTCFullYear()}`), by = {};
    for (const r of rows || []) if (r.value != null) (by[r.country.value] ??= []).push([+r.date, r.value]);
    return { what, unit: '%', source: 'World Bank', countries: Object.entries(by).map(([name, points]) => ({ name, points: points.sort((a, b) => a[0] - b[0]) })) };
  });
}

/** What large traders hold in US futures, from the weekly report of the regulator. */
const CONTRACTS = { gold: '088691', silver: '084691', oil: '067651', euro: '099741', yen: '097741', sp500: '13874A', bitcoin: '133741' };
export async function positions(what = 'gold') {
  if (!Object.hasOwn(CONTRACTS, what)) throw new Refused(`what must be one of ${Object.keys(CONTRACTS).join(', ')}`);
  return keep(`positions:${what}`, 21600, async () => {
    const rows = await get(`https://publicreporting.cftc.gov/resource/6dca-aqww.json?$where=${encodeURIComponent(`cftc_contract_market_code='${CONTRACTS[what]}'`)}&$order=${encodeURIComponent('report_date_as_yyyy_mm_dd DESC')}&$limit=104`);
    return { what, source: 'CFTC', weeks: rows.map((r) => ({ date: r.report_date_as_yyyy_mm_dd.slice(0, 10), funds: r.noncomm_positions_long_all - r.noncomm_positions_short_all, hedgers: r.comm_positions_long_all - r.comm_positions_short_all })).reverse() };
  });
}

export async function find(text) {
  const q = String(text || '').trim().slice(0, 60); if (!q) throw new Refused('Say what to look for');
  return keep(`find:${q.toLowerCase()}`, 3600, async () => ({ found: (await get(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`)).quotes.filter((x) => x.symbol).map((x) => ({ symbol: x.symbol, name: x.shortname || x.longname || x.symbol, kind: x.quoteType, place: x.exchDisp })) }));
}

async function sec(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'ARX-Arena' }, signal: AbortSignal.timeout(12000), redirect: 'error' });
  if ([401, 403, 429].includes(response.status)) throw new Refused('SEC refused the request.');
  if (!response.ok) throw Error('SEC unavailable');
  return response.json();
}

// The SEC refuses its ticker list to a client that gives no contact, so these numbers are kept here. Each was checked against data.sec.gov on 31 December 2026.
export const CIK = { AAPL: 320193, NVDA: 1045810, TSLA: 1318605, MSFT: 789019, AMZN: 1018724, GOOGL: 1652044, META: 1326801, JPM: 19617, V: 1403161, 'BRK-B': 1067983, LLY: 59478, AVGO: 1730168, WMT: 104169, NFLX: 1065280, AMD: 2488, INTC: 50863, COIN: 1679788, MSTR: 1050446, PLTR: 1321655, BA: 12927, DIS: 1744489, KO: 21344, NEM: 1164727, ORCL: 1341439, MA: 1141391, COST: 909832, GS: 886982, PFE: 78003, CVX: 93410 };
export async function filings(symbol) {
  if (typeof symbol !== 'string' || !/^(?:[a-z]{1,6}(?:[.-][a-z])?|\d{1,10})$/i.test(symbol)) throw new Refused('Enter a US ticker or CIK.');
  const ticker = symbol.toUpperCase().replace('.', '-'), cik = /^\d+$/.test(symbol) ? symbol : Object.hasOwn(CIK, ticker) ? CIK[ticker] : null;
  if (cik === null) throw new Refused(`${ticker} is not in the list of ${Object.keys(CIK).length} companies here. Enter its CIK, the company number at sec.gov.`);
  if (!/^\d{1,10}$/.test(String(cik)) || !Number(cik)) throw new Refused('Unknown US company.');
  return keep('sec-' + Number(cik), 300, async () => {
    const data = await sec('https://data.sec.gov/submissions/CIK' + String(cik).padStart(10, '0') + '.json');
    const recent = data.filings.recent;
    const rows = recent.accessionNumber.slice(0, 10).map((id, i) => {
      const form = recent.form[i], date = recent.filingDate[i];
      if (!/^\d{10}-\d{2}-\d{6}$/.test(id) || typeof form !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date)) throw Error('Invalid filing');
      return { form, date, link: 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + id.replaceAll('-', '') + '/' + id + '-index.html' };
    });
    return { rows };
  });
}
