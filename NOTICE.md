# What ARX Arena uses

| Part | Source | Licence |
|---|---|---|
| Charts, `web/vendor/klinecharts.js` | [KLineChart 9.8](https://github.com/klinecharts/KLineChart) | Apache-2.0 |
| Boxes, `web/vendor/gridstack.js` | [gridstack.js 12](https://github.com/gridstack/gridstack.js) | MIT |
| Manrope, `web/fonts` | [The Manrope Project Authors](https://github.com/sharanda/manrope) | OFL-1.1 |
| Vazirmatn, `web/fonts` | [The Vazirmatn Project Authors](https://github.com/rastikerdar/vazirmatn) | OFL-1.1 |
| S&P composite from 1871 | [Robert Shiller](http://www.econ.yale.edu/~shiller/data.htm), through [datasets/s-and-p-500](https://github.com/datasets/s-and-p-500) | PDDL |
| Gold from 1833 | [datasets/gold-prices](https://github.com/datasets/gold-prices) | PDDL |
| US market by day from 1926 | [Kenneth R. French data library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html), © Eugene F. Fama and Kenneth R. French | Only figures worked out from it are here |
| Live prices | Binance public market data; Yahoo Finance, which has no official public API and may change | Fetched when you ask, not stored |
| Dollar, gold and coins of Tehran | [priceto.day](https://priceto.day), from [margani/pricedb](https://github.com/margani/pricedb) | MIT |
| Options, funding, mood | Deribit, OKX, alternative.me, CoinGecko | Fetched when you ask |
| Rates, economies, large traders | US Treasury, World Bank, CFTC | Fetched when you ask |
| Accounts of traders | [Hyperliquid](https://hyperliquid.xyz), public | Counted once a day |
| News and calendar | Public feeds; each headline links to its publisher | Fetched when you ask |
| Fair play | Binance public book and trades; OKX funding and open interest | Fetched when you ask |
| Intel | rekt.news RSS; SEC and CFTC releases; BaFin measures (source: BaFin); Kraken and Coinbase status pages. DefiLlama hacks only when `ARX_INTEL_DEFILLAMA=1` | Headline and link; see [docs/FAIR.md](docs/FAIR.md) |
| Collector, `collector/` | Uses [CCXT](https://github.com/ccxt/ccxt) (MIT), [databento-python](https://github.com/databento/databento-python) (Apache-2.0), [tardis-machine](https://github.com/tardis-dev/tardis-machine) (MPL-2.0, its own process), [Polars](https://github.com/pola-rs/polars) and [DuckDB](https://github.com/duckdb/duckdb) (MIT) as installed packages | No code copied |

The strategies are common published ideas, written here from scratch. No code comes from the projects in [docs/PROJECTS.md](docs/PROJECTS.md).
