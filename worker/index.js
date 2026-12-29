// Robots that never sleep, on the free plan of Cloudflare: every two minutes this wakes, checks and writes to Telegram or Discord.
// cd worker && npx wrangler kv namespace create MEMORY (put its id in wrangler.toml), npx wrangler secret put TELEGRAM_TOKEN, npx wrangler deploy
import { check, KINDS } from '../web/robot-core.js';
import robots from '../robots.json';

const tool = (api) => async (name, input = {}) => { const r = await fetch(`${api}/${name}?${new URLSearchParams(input)}`), b = await r.json(); if (!r.ok) throw new Error(b.error); return b; };
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => { if (!r.ok) console.error('Not delivered', r.status); });
export async function turn(env, now, list = robots, ask = tool(env.API || 'https://arx-arena.vercel.app/api'), send = async (text) => { await Promise.all([env.TELEGRAM_TOKEN && env.TELEGRAM_CHAT && post(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, { chat_id: env.TELEGRAM_CHAT, text }), env.DISCORD_WEBHOOK && post(env.DISCORD_WEBHOOK, { content: text, allowed_mentions: { parse: [] } })]); }) {
  const all = JSON.parse((await env.MEMORY.get('robots')) || '{}'), before = JSON.stringify(all);
  for (const r of list) { if (r.on === false || !Object.hasOwn(KINDS, r.kind)) continue; const m = (all[r.name] ??= { next: 0, mind: {} }); if (m.next > now) continue; m.next = now + Math.max(55, KINDS[r.kind].every) * 1000; try { const a = await check(r, ask, m.mind); if (a?.ring) await send(`${r.name}\n${a.ring}`); } catch (e) { console.error(r.name, e.message); } }
  const after = JSON.stringify(all); if (after !== before) await env.MEMORY.put('robots', after);
}
export default { scheduled: (event, env, ctx) => ctx.waitUntil(turn(env, Date.now())), fetch: () => new Response('ARX Arena robots are awake.\n') };
