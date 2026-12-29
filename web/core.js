// Small helpers every box uses.
export const $ = (id) => document.getElementById(id);
export const store = (() => { try { localStorage.tlTest = 1; return localStorage; } catch { return {}; } })();
export const load = (k, d) => { try { return JSON.parse(store[k]) ?? d; } catch { return d; } }, save = (k, v) => { try { store[k] = JSON.stringify(v); } catch { /* storage is full or off */ } };
export const el = (tag, props = {}, ...kids) => { const { style, data, ...p } = props || {}, e = Object.assign(document.createElement(tag), p); if (style) e.style.cssText = style; if (data) Object.assign(e.dataset, data); for (const k of Object.keys(p)) if (k.startsWith('aria') || k === 'role') e.setAttribute(k.replace(/^aria(.)/, (_, c) => `aria-${c.toLowerCase()}`), p[k]); e.append(...kids.flat().filter((k) => k != null && k !== false)); return e; };
export const svg = (tag, props = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) if (k === 'text') e.textContent = v; else e.setAttribute(k, v); e.append(...kids.flat().filter(Boolean)); return e; };
export const pct = (x, d = 0) => (x == null ? '–' : `${(x * 100).toFixed(d)}%`), signed = (x, d = 2) => `${x >= 0 ? '+' : ''}${pct(x, d)}`;
export const money = (x) => (x == null || !Number.isFinite(x) ? '–' : x.toLocaleString('en-US', { maximumFractionDigits: Math.abs(x) >= 1e5 ? 0 : Math.abs(x) >= 100 ? 2 : Math.abs(x) >= 1 ? 4 : 8, minimumFractionDigits: Math.abs(x) >= 1 && Math.abs(x) < 1e5 ? 2 : 0 }));
export const short = (x) => Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(x), updown = (x) => (x >= 0 ? 'up' : 'down');
/** The clock the user chose in the settings; empty is the clock of the device. */
export const zone = () => { const z = load('tlLook', {}).zone; return z ? { timeZone: z } : {}; };
export const clock = (t, s) => new Date(t).toLocaleTimeString('en-GB', { ...zone(), hour: '2-digit', minute: '2-digit', ...(s && { second: '2-digit' }) });
export const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
export const left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0'); return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
/** Fills a box. Parts that do not apply are false or null and are left out. */
export const put = (box, ...kids) => box.replaceChildren(...kids.flat().filter((k) => k != null && k !== false && k !== ''));
const waiting = new Map();
/** Asks ARX Arena. Boxes that ask the same at the same time share one request. */
export async function tool(name, input = {}) {
  const q = new URLSearchParams(Object.entries(input).filter(([, v]) => v != null && v !== '')), url = `/api/${name}?${q}`;
  if (!waiting.has(url)) waiting.set(url, (async () => { const r = await fetch(url), b = await r.json().catch(() => ({ error: 'No answer from ARX Arena' })); if (!r.ok) throw new Error(b.error || 'No answer'); return b; })().finally(() => setTimeout(() => waiting.delete(url), 1500)));
  return waiting.get(url);
}
let sound; /** Two short tones. Browsers allow it after the first click on the page. */
export function ring(high = true) { if (load('tlLook', {}).sound === false) return; try { sound ??= new AudioContext(); sound.resume(); [0, 0.18].forEach((d, i) => { const o = sound.createOscillator(), g = sound.createGain(); o.frequency.value = high ? 660 + i * 220 : 520 - i * 170; g.gain.setValueAtTime(0.0001, sound.currentTime + d); g.gain.exponentialRampToValueAtTime(0.25, sound.currentTime + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + d + 0.16); o.connect(g).connect(sound.destination); o.start(sound.currentTime + d); o.stop(sound.currentTime + d + 0.17); }); } catch { /* no sound here */ } }
export function tell(title, body, high) { ring(high); if (globalThis.Notification?.permission === 'granted') try { new Notification(title, { body, tag: title }); } catch { /* phones allow this only from a service worker */ } }
export const color = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
/** Lines over a shared width. series: [{ points: [[x, y]], color, area }] */
export function plot(series, { h = 150, y = (v) => short(v), x, zero } = {}) {
  const all = series.flatMap((s) => s.points), xs = all.map((p) => p[0]), ys = [...all.map((p) => p[1]), ...(zero ? [0] : [])], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), W = 400, X = (v) => ((v - x0) / (x1 - x0 || 1)) * (W - 46), Y = (v) => 8 + (1 - (v - y0) / (y1 - y0 || 1)) * (h - 30);
  return svg('svg', { class: 'plot', viewBox: `0 0 ${W} ${h}`, role: 'img' }, [y1, (y0 + y1) / 2, y0].map((v) => [svg('path', { d: `M0 ${Y(v)}H${W - 46}`, stroke: 'var(--line)' }), svg('text', { x: W - 40, y: Y(v) + 4, text: y(v) })]).flat(), zero && svg('path', { d: `M0 ${Y(0)}H${W - 46}`, stroke: 'var(--ink-2)', 'stroke-dasharray': '3 3' }),
    series.map((s) => svg('path', { d: `M${s.points.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L')}`, fill: 'none', stroke: s.color || 'var(--blue)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', ...(s.dash && { 'stroke-dasharray': s.dash }) })), x && [svg('text', { x: 0, y: h - 4, text: x(x0) }), svg('text', { x: W - 46, y: h - 4, 'text-anchor': 'end', text: x(x1) })]);
}
