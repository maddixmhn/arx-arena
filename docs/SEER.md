# The Seer

A seer who names one price for a day next year is guessing. This one names **chances**, and its chances can be checked.

## How it looks ahead

1. It cuts the real past of a market into pieces of 20 days and lays them end to end, by chance, into thousands of possible years. Crashes, quiet months and rallies of the past all return, in a new order.
2. If the market is wilder or calmer than usual now, the first months are too. This fades over about two months.
3. Half of the average past growth is counted for the future, because past growth is a poor promise.
4. It counts: how many futures end higher, how wide they spread, how many halve or double on the way.

Until the day comes all these futures are possible. Then one of them has happened and the others are gone.

## Was it right?

It was sent back in time, with only what was known then, and asked for the next year:

| Market | Times asked | Inside the 90% range |
|---|---|---|
| S&P 500, since 1926 | 190 | 95% |
| Gold | 89 | 85% |
| Nvidia | 96 | 86% |
| EUR/USD | 77 | 94% |
| Bitcoin | 22 | 95% |

The years overlap, so the true number of separate tests is smaller, for Bitcoin only about five.

The **side** is another matter. For US shares and gold it did a little better than a coin, because they usually grow. For Bitcoin, Ether and the euro it did not.

## Seals

Once a week it writes its words for 13 markets to `seer.json` in the [`record`](https://github.com/maddixmhn/arx-arena/tree/record) branch. They are opened after a week, a month, a quarter, half a year and a year.

## What else it could hear

News, interest rates, fear and greed, large traders and models are all in ARX Arena, but they do **not** change the numbers of the Seer. A voice is let in only when it makes sealed forecasts better on days nobody has seen. The order of buying and selling was tried for the next bar and did not help, so it stayed out.

Old sayings had to pass the same door. Over 100 years the Santa Claus rally and "not on Mondays" hold; "Sell in May" and "Buy when there is blood" are not shown.

The code is `engine/seer.mjs`, `scripts/seer-record.mjs` and `tests/seer.test.mjs`.
