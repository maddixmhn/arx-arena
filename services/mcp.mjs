// Model Context Protocol, answered message by message. Used over the web and over standard input.
import { Refused } from '../engine/data.mjs';
import { call, tools } from './tools.mjs';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const list = Object.entries(tools).map(([name, t]) => ({
  name, description: t.about, inputSchema: { type: 'object', properties: t.input, ...(t.need && { required: t.need }) }, annotations: { readOnlyHint: true, openWorldHint: true },
}));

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
      try { return reply({ content: [{ type: 'text', text: JSON.stringify(await call(m.params.name, m.params.arguments ?? {})) }] }); } catch (e) {
        return reply({ isError: true, content: [{ type: 'text', text: e instanceof Refused ? e.message : 'The price source did not answer. Try again in a minute.' }] });
      }
    }
    default: return fail(-32601, 'Unknown method');
  }
}
