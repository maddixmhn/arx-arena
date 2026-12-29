// Wakes the team once, on GitHub, every hour. node scripts/team-record.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';
import { call } from '../services/tools.mjs';
import { beat } from '../web/team-core.js';
const file = path.join(process.argv[2] || 'record', 'team.json'), old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}, { state } = await beat({ ...old, next: {} }, { tool: call });
fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify({ ...state, beats: (old.beats || 0) + 1, since: old.since || Date.now(), at: Date.now() })}\n`);
for (const [k, n] of Object.entries(state.notes)) console.log(k, n.said || '', n.trouble ? `trouble: ${n.trouble}` : '');
