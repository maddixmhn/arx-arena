// Everything on one computer: node server.mjs, then http://localhost:4600
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { handle } from './services/http.mjs';

const root = path.join(import.meta.dirname, 'web'), port = Number(process.env.PORT) || 4600;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/api')) {
    const body = req.method === 'POST' ? await new Response(req).text() : undefined;
    const r = await handle(new Request(`http://localhost${req.url}`, { method: req.method, body }));
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text()); return;
  }
  let file; try { file = path.join(root, decodeURIComponent(pathname)); } catch { file = ''; }
  if (file && !path.extname(file)) file = pathname.endsWith('/') ? path.join(file, 'index.html') : `${file}.html`;
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log(`ARX Arena: http://localhost:${port}`));
