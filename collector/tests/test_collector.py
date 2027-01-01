"""Tests that run on the standard library alone. Store tests run when Polars and DuckDB are installed."""
import importlib.util
import io
import json
import tempfile
import threading
import unittest
import urllib.request
from types import SimpleNamespace as NS

from arx_collector import schema
from arx_collector.ccxt_source import CcxtSource
from arx_collector.databento_source import DatabentoSource, UNDEF
from arx_collector.server import serve
from arx_collector.tardis_source import TardisMachine

HAS_STORE = all(importlib.util.find_spec(m) for m in ("polars", "duckdb"))


class Schema(unittest.TestCase):
    def test_book_is_sorted_cleaned_and_checked(self):
        b = schema.book(5, "x", "BTC", [["99", "1"], {"price": 100, "size": 2}], [[101, 1], [0, 3]])
        self.assertEqual(b["bids"], [[100.0, 2.0], [99.0, 1.0]])
        self.assertEqual(b["asks"], [[101.0, 1.0]])
        with self.assertRaises(schema.Bad):
            schema.book(1, "x", "BTC", [[101, 1]], [[100, 1]])

    def test_trade_order_and_bar_read_databento_letters(self):
        self.assertEqual(schema.trade(1, 10, 2, "A")["side"], "sell")
        self.assertEqual(schema.order(1, "C", "B", 10, 2, 7), {"time": 1, "action": "cancel", "side": "bid", "price": 10.0, "size": 2.0, "order": "7"})
        with self.assertRaises(schema.Bad):
            schema.order(1, "X", "B", 1, 1, 1)
        with self.assertRaises(schema.Bad):
            schema.bar(1, 10, 9, 8, 9.5, 1)

    def test_a_book_is_rebuilt_from_order_events(self):
        ob = schema.OrderBook("cme", "ESH7")
        for e in [("A", "B", 100, 5, 1), ("A", "B", 100, 3, 2), ("A", "A", 101, 4, 3), ("C", "B", 100, 2, 1), ("M", "A", 102, 4, 3), ("T", "A", 100, 1, 9), ("C", "B", 100, 3, 2)]:
            ob.apply(schema.order(1, e[0], e[1], e[2], e[3], e[4]))
        snap = ob.snapshot()
        self.assertEqual(snap["bids"], [[100.0, 3.0]])
        self.assertEqual(snap["asks"], [[102.0, 4.0]])
        ob.apply(schema.order(2, "R", None, 0, 0, None))
        self.assertEqual(ob.orders, {})


class FakeExchange:
    def load_markets(self):
        return {"BTC/USDT": {"id": "BTCUSDT"}}

    def fetch_order_book(self, symbol, depth):
        assert symbol == "BTC/USDT"
        return {"timestamp": 1000, "bids": [[99.5, 1, 3], [99.0, 2]], "asks": [[100.5, 1]]}

    def fetch_trades(self, symbol, limit=None):
        return [{"timestamp": 3, "price": 100, "amount": 1, "side": "buy", "id": "b"}, {"timestamp": 2, "price": 99, "amount": 2, "side": "sell", "id": "a"}, {"timestamp": 4, "price": None, "amount": 1}]

    def fetch_ohlcv(self, symbol, frame, limit=None):
        return [[0, 1, 2, 0.5, 1.5, 10], [1, 1, 0.5, 2, 1.5, 10]]


class Sources(unittest.TestCase):
    def test_ccxt_data_comes_out_in_the_shared_shape(self):
        s = CcxtSource("binance", FakeExchange())
        self.assertEqual(s.book("BTCUSDT")["bids"][0], [99.5, 1.0])
        self.assertEqual([t["id"] for t in s.trades("BTC/USDT")], ["a", "b"])
        self.assertEqual(len(s.bars("BTCUSDT")), 1)
        with self.assertRaises(ValueError):
            s.resolve("ETHUSDT")

    def test_databento_records_turn_into_prices_and_milliseconds(self):
        mbo = [NS(ts_event=1_000_000, action="N", side="N", price=UNDEF, size=0, order_id=0), NS(ts_event=1_700_000_000_123_000_000, action="A", side="B", price=4_100_250_000_000, size=3, order_id=55)]
        trades = [NS(ts_event=1_000_000, action="T", side="N", price=UNDEF, size=1, sequence=8), NS(ts_event=2_000_000, action="T", side=ord("A"), price=4_100_000_000_000, size=1, sequence=9)]
        mbp = [NS(ts_event=3_000_000, levels=[NS(bid_px=4_099_000_000_000, bid_sz=2, ask_px=4_101_000_000_000, ask_sz=1), NS(bid_px=UNDEF, bid_sz=0, ask_px=UNDEF, ask_sz=0)])]
        data = {"mbo": mbo, "trades": trades, "mbp-10": mbp}
        client = NS(timeseries=NS(get_range=lambda **kw: data[kw["schema"]]))
        s = DatabentoSource(client=client)
        o = next(s.orders("ESH7", "2027-01-01", "2027-01-02"))
        self.assertEqual((o["time"], o["action"], o["side"], o["price"]), (1_700_000_000_123, "add", "bid", 4100.25))
        t = next(s.trades("ESH7", "a", "b"))
        self.assertEqual((t["time"], t["side"], t["price"]), (2, "sell", 4100.0))
        self.assertEqual(next(s.books("ESH7", "a", "b"))["asks"], [[4101.0, 1.0]])

    def test_databento_needs_a_key_on_this_machine(self):
        import os
        old = os.environ.pop("DATABENTO_API_KEY", None)
        try:
            with self.assertRaises(RuntimeError):
                DatabentoSource()
        finally:
            if old is not None:
                os.environ["DATABENTO_API_KEY"] = old

    def test_tardis_machine_replay_is_read_line_by_line(self):
        lines = [
            {"type": "trade", "symbol": "BTCUSDT", "exchange": "binance", "id": "1", "price": 100, "amount": 0.5, "side": "buy", "timestamp": "2024-03-01T00:00:00.123Z"},
            {"type": "book_snapshot", "symbol": "BTCUSDT", "exchange": "binance", "bids": [{"price": 99, "amount": 1}, {"price": None, "amount": None}], "asks": [{"price": 101, "amount": 2}], "timestamp": "2024-03-01T00:00:01.000Z"},
            {"type": "disconnect"},
        ]
        seen = {}
        def opener(url):
            seen["url"] = url
            return io.BytesIO(("\n".join(json.dumps(l) for l in lines) + "\n").encode())
        out = list(TardisMachine("http://tm:8000", opener).replay("binance", ["btcusdt"], "2024-03-01", "2024-03-02"))
        self.assertIn("/replay-normalized?options=", seen["url"])
        self.assertEqual(out[0], ("trade", {"time": 1709251200123, "price": 100.0, "size": 0.5, "side": "buy", "id": "1"}))
        self.assertEqual(out[1][1]["bids"], [[99.0, 1.0]])
        self.assertEqual(len(out), 2)


class Server(unittest.TestCase):
    def test_the_core_can_read_books_and_trades_over_http(self):
        server = serve(CcxtSource("binance", FakeExchange()), port=0)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_address[1]}"
        try:
            def get(p):
                with urllib.request.urlopen(base + p) as r:
                    return json.loads(r.read())
            self.assertTrue(get("/health")["ok"])
            self.assertEqual(get("/book?symbol=BTCUSDT")["asks"], [[100.5, 1.0]])
            self.assertEqual(len(get("/trades?symbol=BTCUSDT&limit=5")["trades"]), 2)
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(base + "/book?symbol=%3Cx%3E")
            self.assertEqual(e.exception.code, 400)
        finally:
            server.shutdown()
            server.server_close()


@unittest.skipUnless(HAS_STORE, "polars and duckdb are not installed")
class StoreTest(unittest.TestCase):
    def test_rows_are_kept_by_day_and_read_back_with_sql(self):
        from arx_collector.store import Store
        with tempfile.TemporaryDirectory() as d:
            s = Store(d)
            day = 86_400_000
            paths = s.write("trade", "binance", "BTC/USDT", [schema.trade(day * 19000 + 5, 100, 1, "buy", "a"), schema.trade(day * 19001 + 5, 101, 2, "sell", "b")])
            self.assertEqual(len(paths), 2)
            self.assertIn("symbol=BTC_USDT", str(paths[0]))
            rows = s.query("trade", "SELECT price, size, side, venue, symbol FROM data WHERE size > ? ORDER BY time", [1])
            self.assertEqual(rows, [{"price": 101.0, "size": 2.0, "side": "sell", "venue": "binance", "symbol": "BTC_USDT"}])
            s.write("book", "binance", "BTC/USDT", [schema.book(day * 19000, "binance", "BTC/USDT", [[99, 1]], [[101, 2]])])
            self.assertEqual(s.query("book", "SELECT bids FROM data")[0]["bids"], [[99.0, 1.0]])


if __name__ == "__main__":
    unittest.main()
