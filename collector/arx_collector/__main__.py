"""arx-collector serve | record | tardis | databento. Run with --help for the options."""
from __future__ import annotations

import argparse
import time



def main(argv=None):
    p = argparse.ArgumentParser(prog="arx-collector")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve", help="Serve live public data over HTTP for the core (ARX_COLLECTOR_URL)")
    s.add_argument("--venue", default="binance")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=4700)
    r = sub.add_parser("record", help="Keep books and trades of one market in daily Parquet")
    r.add_argument("--venue", default="binance")
    r.add_argument("--symbol", required=True)
    r.add_argument("--every", type=float, default=2.0, help="Seconds between two books")
    r.add_argument("--store", default="data")
    t = sub.add_parser("tardis", help="Replay history from tardis-machine into Parquet")
    t.add_argument("--exchange", required=True)
    t.add_argument("--symbol", required=True)
    t.add_argument("--start", required=True)
    t.add_argument("--end", required=True)
    t.add_argument("--store", default="data")
    d = sub.add_parser("databento", help="Fetch Databento history into Parquet (paid; DATABENTO_API_KEY)")
    d.add_argument("--dataset", default="GLBX.MDP3")
    d.add_argument("--symbol", required=True)
    d.add_argument("--schema", choices=["mbo", "trades", "mbp-10", "ohlcv-1m"], default="trades")
    d.add_argument("--start", required=True)
    d.add_argument("--end", required=True)
    d.add_argument("--store", default="data")
    a = p.parse_args(argv)

    if a.cmd == "serve":
        from .ccxt_source import CcxtSource
        from .server import serve
        server = serve(CcxtSource(a.venue), a.host, a.port)
        print(f"arx-collector: http://{a.host}:{a.port}  (set ARX_COLLECTOR_URL to this in the core)")
        server.serve_forever()
    elif a.cmd == "record":
        from .ccxt_source import CcxtSource
        from .store import Store
        src, store, seen = CcxtSource(a.venue), Store(a.store), {}
        while True:
            store.write("book", a.venue, a.symbol, [src.book(a.symbol)])
            fresh = [x for x in src.trades(a.symbol) if (x["time"], x["id"]) not in seen]
            if fresh:
                store.write("trade", a.venue, a.symbol, fresh)
                seen.update({(x["time"], x["id"]): True for x in fresh})
                while len(seen) > 20000:  # keep only the newest keys
                    seen.pop(next(iter(seen)))
            time.sleep(a.every)
    elif a.cmd == "tardis":
        from .store import Store
        from .tardis_source import TardisMachine
        store, batch = Store(a.store), {"book": [], "trade": []}
        for kind, row in TardisMachine().replay(a.exchange, [a.symbol], a.start, a.end):
            batch[kind].append(row)
            if len(batch[kind]) >= 50000:
                store.write(kind, a.exchange, a.symbol, batch[kind])
                batch[kind] = []
        for kind, rows in batch.items():
            if rows:
                store.write(kind, a.exchange, a.symbol, rows)
    elif a.cmd == "databento":
        from .databento_source import DatabentoSource
        from .store import Store
        src, store = DatabentoSource(a.dataset), Store(a.store)
        read = {"mbo": ("order", src.orders), "trades": ("trade", src.trades), "mbp-10": ("book", src.books), "ohlcv-1m": ("bar", src.bars)}[a.schema]
        store.write(read[0], a.dataset, a.symbol, list(read[1](a.symbol, a.start, a.end)))


if __name__ == "__main__":
    main()
