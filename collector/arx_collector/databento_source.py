"""CME futures, equities and other venues from Databento (databento-python, Apache-2.0).

Databento is paid. The key is read from DATABENTO_API_KEY on this machine and never leaves it.
Prices arrive as integers of 1e-9 and times in nanoseconds; both are turned into schema.py.
"""
from __future__ import annotations

import os

from . import schema

UNDEF = 2**63 - 1


def _char(x):
    return chr(x) if isinstance(x, int) else str(x)


def _px(x):
    return None if x is None or x == UNDEF else x / 1e9


class DatabentoSource:
    def __init__(self, dataset: str = "GLBX.MDP3", client=None):
        if client is None:
            key = os.environ.get("DATABENTO_API_KEY")
            if not key:
                raise RuntimeError("Set DATABENTO_API_KEY on this machine. Databento is a paid service.")
            import databento as db  # optional: pip install "arx-collector[databento]"
            client = db.Historical(key)
        self.client, self.dataset = client, dataset

    def _get(self, symbol, schema_name, start, end, stype_in="raw_symbol"):
        return self.client.timeseries.get_range(dataset=self.dataset, symbols=[symbol], schema=schema_name, start=start, end=end, stype_in=stype_in)

    def orders(self, symbol, start, end, **kw):
        """Market by order (L3): every add, cancel, modify, trade and fill, oldest first."""
        for r in self._get(symbol, "mbo", start, end, **kw):
            try:  # action N (none) and other records without a book change are skipped
                yield schema.order(r.ts_event // 1_000_000, _char(r.action), _char(r.side), _px(r.price) or 0.0, r.size, r.order_id)
            except (schema.Bad, TypeError):
                continue

    def trades(self, symbol, start, end, **kw):
        for r in self._get(symbol, "trades", start, end, **kw):
            try:
                yield schema.trade(r.ts_event // 1_000_000, _px(r.price), r.size, _char(r.side), getattr(r, "sequence", None))
            except (schema.Bad, TypeError):
                continue

    def books(self, symbol, start, end, **kw):
        """Top ten levels after each change (mbp-10)."""
        for r in self._get(symbol, "mbp-10", start, end, **kw):
            bids = [(_px(l.bid_px), l.bid_sz) for l in r.levels if _px(l.bid_px)]
            asks = [(_px(l.ask_px), l.ask_sz) for l in r.levels if _px(l.ask_px)]
            try:
                yield schema.book(r.ts_event // 1_000_000, self.dataset, symbol, bids, asks)
            except schema.Bad:
                continue

    def bars(self, symbol, start, end, frame: str = "1m", **kw):
        for r in self._get(symbol, f"ohlcv-{frame}", start, end, **kw):
            try:
                yield schema.bar(r.ts_event // 1_000_000, _px(r.open), _px(r.high), _px(r.low), _px(r.close), r.volume)
            except (schema.Bad, TypeError):
                continue
