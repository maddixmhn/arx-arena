#!/usr/bin/env node
// Runs your robots day and night: node robots.mjs [robots.json]
// They write to the screen and, when set, to TELEGRAM_TOKEN + TELEGRAM_CHAT or DISCORD_WEBHOOK.
import fs from 'node:fs';
import { call } from './services/tools.mjs';
import { check, KINDS } from './web/robot-core.js';

const file = process.argv[2] || 'robots.json', robots = JSON.parse(fs.readFileSync(file, 'utf8')).filter((r) => r.on !== false && Object.hasOwn(KINDS, r.kind)), { TELEGRAM_TOKEN: token, TELEGRAM_CHAT: chat, DISCORD_WEBHOOK: hook } = process.env;
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }).then((r) => { if (!r.ok) console.error('The message was not delivered:', r.status); }).catch(() => console.error('The message was not delivered'));
async function send(text) { console.log(new Date().toISOString(), text); await Promise.all([token && chat && post(`https://api.telegram.org/bot${token}/sendMessage`, { chat_id: chat, text }), hook && post(hook, { content: text, allowed_mentions: { parse: [] } })]); }
if (!robots.length) { console.error(`No robot is on in ${file}`); process.exit(1); }
console.log(`${robots.length} robots at work`);
for (const r of robots) { const memory = {}; (async function turn() { try { const a = await check(r, call, memory); if (a?.ring) await send(`${r.name}\n${a.ring}`); } catch (e) { console.error(r.name, e.message); } setTimeout(turn, KINDS[r.kind].every * 1000); })(); }
