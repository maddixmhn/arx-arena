#!/usr/bin/env node
// Local MCP server: one JSON message per line.
import { createInterface } from 'node:readline';
import { answer } from './mcp.mjs';

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue;
  let m; try { m = JSON.parse(line); } catch { process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Not JSON"}}\n'); continue; }
  const a = await answer(m);
  if (a) process.stdout.write(`${JSON.stringify(a)}\n`);
}
