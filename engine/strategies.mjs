// Each strategy marks the bars where it would act: 1 long, -1 short, 0 nothing.
// It may read only the bar itself and the bars before it. tests/engine.test.mjs checks that.
import { adx, atr, bollinger, ema, highest, lowest, macd, rsi, sma, stochastic, supertrend } from './indicators.mjs';

const crossUp = (a, b, i) => i > 0 && a[i - 1] != null && b[i - 1] != null && a[i - 1] <= b[i - 1] && a[i] > b[i];
const crossDown = (a, b, i) => crossUp(b, a, i);
const mark = (bars, long, short) => bars.map((_, i) => (long(i) ? 1 : short(i) ? -1 : 0));
const closes = (bars) => bars.map((b) => b.close);

export const strategies = [
  { id: 'ema-cross', name: 'EMA 20/50 cross', kind: 'trend', run(bars) {
    const a = ema(closes(bars), 20), b = ema(closes(bars), 50);
    return mark(bars, (i) => crossUp(a, b, i), (i) => crossDown(a, b, i));
  } },
  { id: 'donchian', name: 'Donchian 20 breakout', kind: 'trend', run(bars) {
    const hi = highest(bars.map((b) => b.high), 20), lo = lowest(bars.map((b) => b.low), 20), c = closes(bars);
    const above = (i) => i > 0 && hi[i - 1] != null && c[i] > hi[i - 1], below = (i) => i > 0 && lo[i - 1] != null && c[i] < lo[i - 1];
    return mark(bars, (i) => above(i) && !above(i - 1), (i) => below(i) && !below(i - 1));
  } },
  { id: 'supertrend', name: 'Supertrend 10/3 flip', kind: 'trend', run(bars) {
    const d = supertrend(bars);
    return mark(bars, (i) => i > 0 && d[i] === 1 && d[i - 1] === -1, (i) => i > 0 && d[i] === -1 && d[i - 1] === 1);
  } },
  { id: 'macd-trend', name: 'MACD cross with the 200 average', kind: 'trend', run(bars) {
    const c = closes(bars), m = macd(c), s = sma(c, 200);
    return mark(bars, (i) => s[i] != null && c[i] > s[i] && crossUp(m.line, m.signal, i), (i) => s[i] != null && c[i] < s[i] && crossDown(m.line, m.signal, i));
  } },
  { id: 'momentum', name: '100-bar momentum turn', kind: 'trend', run(bars) {
    const c = closes(bars), up = (i) => i >= 100 && c[i] > c[i - 100];
    return mark(bars, (i) => i > 100 && up(i) && !up(i - 1), (i) => i > 100 && !up(i) && up(i - 1));
  } },
  { id: 'pullback', name: 'Pullback to EMA 20 in a strong trend', kind: 'trend', run(bars) {
    const e = ema(closes(bars), 20), t = adx(bars);
    const strong = (i) => i > 0 && t.adx[i] > 25 && e[i - 1] != null;
    return mark(bars, (i) => strong(i) && t.pdi[i] > t.mdi[i] && bars[i].low <= e[i] && bars[i].close > e[i] && bars[i - 1].low > e[i - 1],
      (i) => strong(i) && t.pdi[i] < t.mdi[i] && bars[i].high >= e[i] && bars[i].close < e[i] && bars[i - 1].high < e[i - 1]);
  } },
  { id: 'rsi2', name: 'RSI 2 dip with the 200 average', kind: 'reversal', run(bars) {
    const c = closes(bars), r = rsi(c, 2), s = sma(c, 200);
    return mark(bars, (i) => s[i] != null && c[i] > s[i] && r[i] < 10 && r[i - 1] >= 10, (i) => s[i] != null && c[i] < s[i] && r[i] > 90 && r[i - 1] <= 90);
  } },
  { id: 'bollinger', name: 'Return inside the Bollinger band', kind: 'reversal', run(bars) {
    const c = closes(bars), b = bollinger(c);
    return mark(bars, (i) => crossUp(c, b.lower, i), (i) => crossDown(c, b.upper, i));
  } },
  { id: 'stochastic', name: 'Stochastic turn from an extreme', kind: 'reversal', run(bars) {
    const s = stochastic(bars);
    return mark(bars, (i) => s.d[i] < 25 && s.d[i] != null && crossUp(s.k, s.d, i), (i) => s.d[i] > 75 && crossDown(s.k, s.d, i));
  } },
  { id: 'squeeze', name: 'Breakout after a quiet band', kind: 'breakout', run(bars) {
    const c = closes(bars), b = bollinger(c), quiet = lowest(b.width.map((w) => w ?? Infinity), 100);
    const tight = (i) => { for (let j = Math.max(120, i - 5); j < i; j++) if (b.width[j] <= quiet[j] * 1.1) return true; return false; };
    return mark(bars, (i) => tight(i) && crossUp(c, b.upper, i), (i) => tight(i) && crossDown(c, b.lower, i));
  } },
];

export const range = (bars) => atr(bars, 14);
