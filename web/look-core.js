// What the user can shape, the ready designs, and how a choice becomes styles. No page is touched here.
const pick = (...l) => ({ list: l }), range = (min, max) => ({ min, max }), HEX = /^#[0-9a-f]{6}$/i;
/** Every setting with its default and what is allowed. */
export const SETTINGS = {
  theme: ['dark', pick('system', 'light', 'dark')], back: ['plain', pick('plain', 'glow', 'grid', 'board', 'picture')], contrast: ['normal', pick('normal', 'high')], accent: ['', 'hex'],
  glass: [0, range(0, 40)], solid: [100, range(20, 100)], corner: [14, range(0, 32)], gap: [5, range(0, 16)], line: [true, 'on'], shadow: [false, 'on'],
  font: ['manrope', pick('manrope', 'system', 'mono', 'serif')], size: [100, range(80, 140)], motion: ['system', pick('system', 'on', 'off')],
  candles: ['green', pick('green', 'asia', 'blue', 'mono', 'own')], rise: ['#1fb584', 'hex'], fall: ['#ef5063', 'hex'], shape: ['candle_solid', pick('candle_solid', 'candle_stroke', 'candle_up_stroke', 'candle_down_stroke', 'ohlc', 'area')], grid: [true, 'on'], colourful: [false, 'on'],
  agent: ['left', pick('left', 'right', 'hidden')], wide: [348, range(260, 560)], side: [true, 'on'], pages: [true, 'on'], zone: ['', pick('', 'Asia/Tehran', 'America/New_York', 'Europe/London', 'Asia/Tokyo', 'UTC')], sound: [true, 'on'], css: ['', 'text'],
};
export const DEFAULTS = Object.fromEntries(Object.entries(SETTINGS).map(([k, [v]]) => [k, v]));
export const DESIGNS = {
  ARX: {}, Paper: { theme: 'light' }, Glass: { back: 'glow', glass: 24, solid: 45, corner: 22, gap: 8, shadow: true }, Bento: { theme: 'light', corner: 28, gap: 10, line: false, shadow: true },
  Terminal: { font: 'mono', corner: 0, gap: 0, size: 95, back: 'grid', colourful: true, shape: 'candle_up_stroke', accent: '#1fb584' }, Chess: { back: 'board', candles: 'mono', corner: 6, solid: 88, glass: 10 }, Calm: { theme: 'light', font: 'serif', contrast: 'high', size: 112, corner: 10, motion: 'off' },
};
const right = (rule, v) => (rule === 'hex' ? v === '' || HEX.test(v) : rule === 'on' ? typeof v === 'boolean' : rule === 'text' ? typeof v === 'string' && v.length < 20000 : rule.list ? rule.list.includes(v) : Number.isFinite(v) && v >= rule.min && v <= rule.max);
/** Keeps only settings that exist and values that are allowed. A file from someone else brings no CSS. */
export function clean(look, { foreign = false } = {}) {
  const out = { ...DEFAULTS }; for (const [k, [, rule]] of Object.entries(SETTINGS)) if (look && Object.hasOwn(look, k) && !(foreign && k === 'css') && right(rule, look[k]) && !(look[k] === '' && (k === 'rise' || k === 'fall'))) out[k] = look[k]; return out;
}
const CANDLES = { green: [['#0a9d74', '#d9344a'], ['#1fb584', '#ef5063']], asia: [['#d9344a', '#0a9d74'], ['#ef5063', '#1fb584']], blue: [['#1668c7', '#c65a00'], ['#4aa8ff', '#ff9d45']], mono: [['#0a0a0a', '#a3a3a3'], ['#fafafa', '#6b6b6b']] };
const FONTS = { manrope: 'Manrope, Vazirmatn, system-ui, sans-serif', system: 'system-ui, Vazirmatn, sans-serif', mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, Vazirmatn, monospace', serif: 'ui-serif, Georgia, Vazirmatn, serif' };
/** Black or white, whichever reads better on this colour. */
export function on(hex) { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), l = 0.2126 * r + 0.7152 * g + 0.0722 * b; return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#0a0a0a' : '#ffffff'; }
/** The style variables of a look. */
export function vars(look, dark) {
  const [rise, fall] = look.candles === 'own' ? [look.rise, look.fall] : CANDLES[look.candles][+dark], v = { '--rise': rise, '--fall': fall, '--on-rise': on(rise), '--radius': `${look.corner}px`, '--font': FONTS[look.font], '--glass': `${look.glass}px`, '--solid': `${look.solid}%`, '--size': look.size / 100, '--wide': `${look.wide}px` };
  if (look.accent) Object.assign(v, { '--blue': look.accent, '--on': on(look.accent), '--blue-soft': `color-mix(in srgb, ${look.accent} 18%, var(--bg))` });
  if (look.colourful) Object.assign(v, { '--up': rise, '--down': fall, '--up-soft': `color-mix(in srgb, ${rise} 18%, var(--bg))`, '--down-soft': `color-mix(in srgb, ${fall} 18%, var(--bg))` });
  if (look.contrast === 'high') Object.assign(v, { '--ink': dark ? '#ffffff' : '#000000', '--ink-2': dark ? '#d6d6d6' : '#3a3a3a', '--line': dark ? '#5c5c5c' : '#8f8f8f' });
  return v;
}
/** Finds a design in plain words, English or Persian. */
const SAID = { Glass: 'glass|shish|شیشه', Bento: 'bento|بنتو', Terminal: 'terminal|ترمینال', Chess: 'chess|shatranj|شطرنج', Calm: 'calm|aroom|آروم|آرام', Paper: 'paper|light|white|roshan|sefid|روشن|سفید', ARX: 'arx|dark|black|tarik|siyah|siah|تاریک|سیاه|مشکی' };
export const said = (text) => Object.keys(SAID).find((k) => new RegExp(SAID[k], 'i').test(text));
