"""Historical crypto replay from tardis-machine (MPL-2.0), run as its own process.

Start it beside the collector, for example `npx tardis-machine --port=8000`. Its key for Tardis.dev
data is set on tardis-machine, not here. This module only reads its HTTP /replay-normalized stream.
"""
from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request
from datetime import datetime

from . import schema


def _ms(iso: str) -> int:
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


class TardisMachine:
    def __init__(self, url: str | None = None, opener=None):
        self.url = (url or os.environ.get("TARDIS_MACHINE_URL", "http://localhost:8000")).rstrip("/")
        self.open = opener or (lambda u: urllib.request.urlopen(u, timeout=60))

    def replay(self, exchange: str, symbols, start: str, end: str, data_types=("trade", "book_snapshot_25_1000ms")):
        """Books and trades in schema.py, in the order tardis-machine sends them."""
        options = {"exchange": exchange, "symbols": list(symbols), "from": start, "to": end, "dataTypes": list(data_types)}
        with self.open(f"{self.url}/replay-normalized?options={urllib.parse.quote_plus(json.dumps(options))}") as r:
            for line in r:
                if not line.strip():
                    continue
                m = json.loads(line)
                try:
                    if m.get("type") == "trade":
                        yield "trade", schema.trade(_ms(m["timestamp"]), m["price"], m["amount"], m.get("side"), m.get("id"))
                    elif m.get("type") == "book_snapshot":
                        yield "book", schema.book(_ms(m["timestamp"]), m["exchange"], m["symbol"], [l for l in m["bids"] if l.get("price")], [l for l in m["asks"] if l.get("price")])
                except schema.Bad:
                    continue
