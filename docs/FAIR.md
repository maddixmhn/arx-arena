# Fair play

ARX Arena is a game where small traders should not lose to whales by tricks they cannot see. The `fair`
tool looks for the tricks in one market now. The `intel` tool brings news of hacks, scams and
enforcement, with the coins you watch first. Both are on the web API, over MCP, and on the page `/fair`.

Every finding is a warning with a confidence, a plain reason, a way to protect yourself and its limits.
None is proof. Public books do not show who placed an order, and an order can be pulled for honest
reasons. ARX Arena cannot place orders and gives no financial advice.

## The checks

| Check | Data | What it looks for |
|---|---|---|
| Whale walls | Book | One order near the price many times the usual level, and a book that leans to one side |
| Spoofing and layering | Several books and trades | Large orders near the price that are pulled before trades reach them; three or more at once is layering |
| Hidden large orders | Books and trades | A price that trades far more than the book showed there, while its order stays |
| Wash trading | Trades | Sizes that break Benford's law, and equal trades back to back from both sides far more often than chance |
| Pump and dump | Bars | A fast rise on a burst of volume, and a fall that gives it back |
| Stop runs and liquidation hunts | Bars, open interest | A spike through an obvious high or low on high volume that closes back inside; falling open interest means forced closing |
| Crowded positions | Funding, open interest | Funding far from usual, or open interest that piles up without a move |

Confidence runs from 0 to 1: low under 0.35, medium from 0.35, high from 0.65. A check that lacks data
says so and has no confidence. The rules are in `engine/fair.mjs`; each has a test with made-up data in
`tests/fair.test.mjs`.

## Where the data comes from

Crypto: the Binance public book and trades, and OKX funding and open interest, read when you ask.
Any other venue, CME futures from Databento included, comes through the collector (`collector/`) when
`ARX_COLLECTOR_URL` is set. The collector keeps keys on your machine; the core never sees one.

## Intel sources

Terms were read on 1 January 2027. Each item shows a headline, a date and a link to its publisher.

| Source | Kind | Terms |
|---|---|---|
| rekt.news RSS | Hacks | Its terms allow reuse of the RSS feed |
| SEC litigation and press releases | Enforcement | Work of the US government. Press releases are kept only when they speak of fraud, manipulation or crypto |
| CFTC enforcement | Enforcement | Work of the US government. The CFTC paused its feeds in October 2026, so this source may be missing |
| BaFin measures and sanctions | Warnings | Reuse allowed with the source named |
| Kraken and Coinbase status pages | Incidents | Public status pages |
| DefiLlama hacks | Hacks | Personal, non-commercial use, no republishing without permission. Off unless `ARX_INTEL_DEFILLAMA=1` on a server you run for yourself |

Chainabuse was left out: its API is proprietary, for personal, non-commercial use, with ten calls a month.
