// Model Context Protocol, answered message by message. Used over the web and over standard input.
import { Refused } from '../engine/data.mjs';
import { call, hold, tools } from './tools.mjs';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const list = Object.entries(tools).map(([name, t]) => ({
  name, description: t.about, inputSchema: { type: 'object', properties: t.input, ...(t.need && { required: t.need }) }, annotations: { readOnlyHint: true, openWorldHint: true },
}));

// Answers kept for as long as the web API lets a cache keep them, so many callers do not each ask the price sources.
const kept = new Map(), ROOM = 500;
const key = (name, input) => `${name} ${JSON.stringify(Object.keys(input).sort().map((k) => [k, input[k]]))}`;
function cached(name, input) {
  const k = key(name, input), seconds = hold(name, input), now = Date.now(), old = kept.get(k);
  if (old && now < old.until) return old.answer;
  const fresh = call(name, input);
  if (seconds > 0) {
    kept.delete(k); kept.set(k, { until: now + seconds * 1000, answer: fresh });
    if (kept.size > ROOM) kept.delete(kept.keys().next().value);
    fresh.catch(() => { if (kept.get(k)?.answer === fresh) kept.delete(k); });
  }
  return fresh;
}
/** Forgets every kept answer. */
export const forget = () => kept.clear();
const structured = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : { result: v });

/** Answer to one message, or null when it needs none. */
export async function answer(m) {
  const reply = (result) => ({ jsonrpc: '2.0', id: m.id, result }), fail = (code, message) => ({ jsonrpc: '2.0', id: m?.id ?? null, error: { code, message } });
  if (m?.jsonrpc !== '2.0' || typeof m.method !== 'string') return fail(-32600, 'Not a JSON-RPC 2.0 request');
  if (m.id === undefined) return null;
  switch (m.method) {
    case 'initialize': return reply({
      protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'arx-arena', version: '0.1.0' },
      instructions: 'Call signal before you give a view on a market, and give its past trades, win share and range with it. When it says no trade, say so; do not invent a trade. Read history for questions about long periods.',
    });
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: list });
    case 'tools/call': {
      if (!Object.hasOwn(tools, m.params?.name)) return fail(-32602, 'Unknown tool');
      const name = m.params.name, args = m.params.arguments, input = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
      try {
        const data = await cached(name, input);
        return reply({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: structured(data) });
      } catch (e) {
        if (!(e instanceof Refused)) console.error('mcp', name, e.message);
        return reply({ isError: true, content: [{ type: 'text', text: e instanceof Refused ? e.message : 'The price source did not answer. Try again in a minute.' }] });
      }
    }
    default: return fail(-32601, 'Unknown method');
  }
}
