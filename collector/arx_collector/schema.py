"""One shape for market data from every source, the same as engine/schema.mjs in the core.

It follows Databento's DBN schemas:
  book  = mbp-N:  {time, venue, symbol, bids: [[price, size]] best first, asks: [[price, size]] best first}
  trade = trades: {time, price, size, side: "buy" | "sell" | None (the side that took), id}
  order = mbo:    {time, action, side: "bid" | "ask" | None, price, size, order}
  bar   = ohlcv:  {time, open, high, low, close, volume}
Times are milliseconds since 1970, UTC.
"""
from __future__ import annotations

import math
import time as clock

ACTIONS = {"A": "add", "C": "cancel", "M": "modify", "T": "trade", "F": "fill", "R": "clear"}


class Bad(ValueError):
    """Data that cannot be true."""


def _real(x) -> bool:
    return isinstance(x, (int, float)) and math.isfinite(x)


def _side(s) -> str | None:
    x = str(s or "").lower()
    if x in ("buy", "b", "bid"):
        return "buy"
    if x in ("sell", "s", "a", "ask"):
        return "sell"
    return None


def _level(l):
    if isinstance(l, dict):
        return float(l.get("price") or "nan"), float(l.get("size", l.get("amount")) or "nan")
    return float(l[0]), float(l[1])


def now() -> int:
    return int(clock.time() * 1000)


def book(time, venue, symbol, bids, asks) -> dict:
    """A book with levels that are numbers, best first, and no crossed or empty side."""
    def clean(levels, down):
        out = [(p, q) for p, q in (_level(l) for l in levels or []) if _real(p) and _real(q) and p > 0 and q > 0]
        return [[p, q] for p, q in sorted(out, key=lambda x: -x[0] if down else x[0])]
    b, a = clean(bids, True), clean(asks, False)
    if not b or not a:
        raise Bad("The order book is empty")
    if b[0][0] >= a[0][0]:
        raise Bad("The order book is crossed")
    return {"time": int(time if time is not None else now()), "venue": venue, "symbol": symbol, "bids": b, "asks": a}


def trade(time, price, size, side=None, id=None) -> dict:
    t = {"time": int(time), "price": float(price), "size": float(size), "side": _side(side), "id": None if id is None else str(id)}
    if not (t["price"] > 0 and t["size"] > 0):
        raise Bad("A trade needs a price and a size")
    return t


def order(time, action, side, price, size, order_id) -> dict:
    a = ACTIONS.get(action, action if action in ACTIONS.values() else None)
    if a is None:
        raise Bad(f"Unknown order action {action!r}")
    s = _side(side)
    return {"time": int(time), "action": a, "side": {"buy": "bid", "sell": "ask"}.get(s), "price": float(price), "size": float(size), "order": None if order_id is None else str(order_id)}


def bar(time, open, high, low, close, volume) -> dict:
    b = {"time": int(time), "open": float(open), "high": float(high), "low": float(low), "close": float(close), "volume": float(volume)}
    if not (b["low"] <= min(b["open"], b["close"]) and b["high"] >= max(b["open"], b["close"])):
        raise Bad("A bar's high and low do not hold its open and close")
    return b


class OrderBook:
    """Rebuilds a book from market-by-order events (L3), keyed by order id.

    Trades and fills do not change the book here: on Databento's venues the cancel or modify that
    follows a fill does. Clear empties the book.
    """

    def __init__(self, venue=None, symbol=None):
        self.venue, self.symbol, self.orders, self.time = venue, symbol, {}, None

    def apply(self, e: dict) -> None:
        self.time = e["time"]
        a, oid = e["action"], e["order"]
        if a == "clear":
            self.orders.clear()
        elif a == "add":
            self.orders[oid] = (e["side"], e["price"], e["size"])
        elif a == "modify":
            self.orders[oid] = (e["side"] or self.orders.get(oid, (None,))[0], e["price"], e["size"])
        elif a == "cancel" and oid in self.orders:
            side, price, size = self.orders[oid]
            left = size - e["size"]
            if left > 0:
                self.orders[oid] = (side, price, left)
            else:
                del self.orders[oid]

    def snapshot(self, depth: int = 10) -> dict:
        levels = {"bid": {}, "ask": {}}
        for side, price, size in self.orders.values():
            if side in levels:
                levels[side][price] = levels[side].get(price, 0) + size
        bids = sorted(levels["bid"].items(), key=lambda x: -x[0])[:depth]
        asks = sorted(levels["ask"].items())[:depth]
        return book(self.time, self.venue, self.symbol, bids, asks)
