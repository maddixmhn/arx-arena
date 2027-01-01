"""A small HTTP service the core reads through ARX_COLLECTOR_URL.

GET /health, /book?symbol=, /trades?symbol=&limit=, /bars?symbol=&frame=&limit=
Answers are JSON in the shape of schema.py. It listens on 127.0.0.1 unless told otherwise.
"""
from __future__ import annotations

import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import schema

SYMBOL = re.compile(r"^[A-Za-z0-9./:_-]{1,40}$")
FRAMES = {"1m", "5m", "15m", "1h", "4h", "1d"}


def _int(q, name, default, lo, hi):
    v = q.get(name, [str(default)])[0]
    if not v.isdigit() or not lo <= int(v) <= hi:
        raise schema.Bad(f"{name} must be from {lo} to {hi}")
    return int(v)


def handler(source):
    class Handler(BaseHTTPRequestHandler):
        def _send(self, code, body):
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *_):  # quiet
            pass

        def do_GET(self):
            url = urlparse(self.path)
            q = parse_qs(url.query)
            try:
                if url.path == "/health":
                    return self._send(200, {"ok": True, "venue": getattr(source, "venue", None)})
                symbol = q.get("symbol", [""])[0]
                if not SYMBOL.match(symbol):
                    raise schema.Bad("symbol is missing or has odd characters")
                if url.path == "/book":
                    return self._send(200, source.book(symbol))
                if url.path == "/trades":
                    return self._send(200, {"trades": source.trades(symbol, _int(q, "limit", 1000, 1, 1000))})
                if url.path == "/bars":
                    frame = q.get("frame", ["5m"])[0]
                    if frame not in FRAMES:
                        raise schema.Bad(f"frame must be one of {sorted(FRAMES)}")
                    return self._send(200, {"bars": source.bars(symbol, frame, _int(q, "limit", 500, 1, 1000))})
                return self._send(404, {"error": "Not found"})
            except (schema.Bad, ValueError) as e:
                return self._send(400, {"error": str(e)})
            except Exception:  # the exchange did not answer
                return self._send(502, {"error": "The source did not answer"})

    return Handler


def serve(source, host="127.0.0.1", port=4700):
    server = ThreadingHTTPServer((host, port), handler(source))
    return server
