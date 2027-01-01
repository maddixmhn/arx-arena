"""Public market data of any exchange CCXT knows (MIT), in the shape of schema.py.

Only public calls are made: books, trades and bars. No keys, no orders.
"""
from __future__ import annotations

from . import schema


class CcxtSource:
    def __init__(self, venue: str = "binance", exchange=None):
        if exchange is None:
            import ccxt  # optional: pip install "arx-collector[exchanges]"
            if not hasattr(ccxt, venue):
                raise ValueError(f"CCXT does not know the exchange {venue!r}")
            exchange = getattr(ccxt, venue)({"enableRateLimit": True})
        self.x, self.venue = exchange, venue

    def resolve(self, symbol: str) -> str:
        """CCXT's name for a market: BTC/USDT stays, BTCUSDT is looked up by the exchange's own id."""
        if "/" in symbol:
            return symbol
        markets = self.x.load_markets()
        for name, m in markets.items():
            if str(m.get("id", "")).upper() == symbol.upper():
                return name
        raise ValueError(f"{self.venue} has no market {symbol!r}")

    def book(self, symbol: str, depth: int = 100) -> dict:
        s = self.resolve(symbol)
        ob = self.x.fetch_order_book(s, depth)
        return schema.book(ob.get("timestamp") or schema.now(), self.venue, s, ob["bids"], ob["asks"])

    def trades(self, symbol: str, limit: int = 1000) -> list[dict]:
        out = []
        for t in self.x.fetch_trades(self.resolve(symbol), limit=limit):
            try:
                out.append(schema.trade(t["timestamp"], t["price"], t["amount"], t.get("side"), t.get("id")))
            except (schema.Bad, TypeError, KeyError):
                continue
        return sorted(out, key=lambda t: t["time"])

    def bars(self, symbol: str, frame: str = "5m", limit: int = 500) -> list[dict]:
        out = []
        for k in self.x.fetch_ohlcv(self.resolve(symbol), frame, limit=limit):
            try:
                out.append(schema.bar(*k[:6]))
            except (schema.Bad, TypeError):
                continue
        return out
