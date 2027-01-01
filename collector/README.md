# ARX Collector

Market data for ARX Arena in one shape. It reads books, trades, order events and bars from CCXT,
Databento and Tardis, keeps them in daily Parquet, and serves them to the core over HTTP.

The core of ARX Arena has no packages and never holds a key. Everything that needs a package or a
key lives here, in its own process, on your own machine.

## What goes where

| Project | Licence | How it is used here |
|---|---|---|
| [ccxt/ccxt](https://github.com/ccxt/ccxt) | MIT | Public books, trades and bars of hundreds of exchanges: `ccxt_source.py` |
| [databento/databento-python](https://github.com/databento/databento-python), [databento/dbn](https://github.com/databento/dbn) | Apache-2.0 | CME futures and equities, market by order (L3): `databento_source.py`. The shape in `schema.py` follows DBN |
| [tardis-dev/tardis-machine](https://github.com/tardis-dev/tardis-machine) | MPL-2.0 | Crypto history, replayed by its own process; read over HTTP: `tardis_source.py` |
| [pola-rs/polars](https://github.com/pola-rs/polars), [duckdb/duckdb](https://github.com/duckdb/duckdb) | MIT | Daily Parquet written with Polars, read with DuckDB SQL: `store.py` |

No code of these projects is copied. Each is a package you install, or a program you run beside this one.
NautilusTrader (LGPL-3.0), Qlib (MIT) and hftbacktest (MIT) read the same Parquet files; they are not
wired in yet.

## Run it

```sh
cd collector
python3 -m venv .venv && . .venv/bin/activate
pip install -e ".[exchanges,store]"          # add databento for CME data

arx-collector serve --venue binance          # http://127.0.0.1:4700
ARX_COLLECTOR_URL=http://127.0.0.1:4700 node ../server.mjs   # the core now reads the book from here

arx-collector record --venue kraken --symbol BTC/USD --store data
arx-collector tardis --exchange binance --symbol btcusdt --start 2024-03-01 --end 2024-03-02   # needs tardis-machine running
DATABENTO_API_KEY=... arx-collector databento --symbol ESH7 --schema mbo --start 2027-01-02 --end 2027-01-03
```

Databento is paid. Its key is read from `DATABENTO_API_KEY` on this machine only. Tardis.dev's key,
if you use one, is set on tardis-machine. The collector makes public calls only: it cannot place an order.

## Tests

```sh
python3 -m unittest discover -s tests -t .   # the store tests run when Polars and DuckDB are installed
```
