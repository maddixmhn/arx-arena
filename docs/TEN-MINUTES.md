# The ten-minute trade

## The rule

1. Wait for the first five-minute candle after New York opens (9:30 there).
2. In the next 30 minutes, go long when the price passes the high of that candle, or short when it passes the low.
3. The stop is the other end of the candle.
4. Close at the end of the five-minute candle after the one that broke out. That is 5 to 10 minutes after entry.
5. No break in 30 minutes: no trade that day.

The idea is old and public; it is known as the opening range breakout. The code is `engine/session.mjs`.

## Why this time

ARX Arena measured, for each time of day, how far a market usually travels in ten minutes. At the New York open the Nasdaq moves about three times its usual distance, and the move is many times the cost of a trade. The *Best hours* box shows the same for any market.

## What the past says

5-minute prices, 39 trading days up to 28 December 2026, after a cost of 0.01%:

| Market | Won | Average | Grade |
|---|---|---|---|
| Nasdaq 100 (QQQ) | 69% | +0.25 R | promising |
| Russell 2000 (IWM) | 67% | +0.16 R | promising |
| S&P 500 (SPY) | 62% | +0.13 R | weak |

R is the distance from entry to stop. +0.25 R means that a trader who risks 100 earned 25 on an average day.

When one candle touches both the entry and the stop, the test counts a loss, because five-minute prices do not show which came first.

## What it does not say

- **39 days is little.** The true share of wins for the Nasdaq can be between 54% and 81%.
- **Luck is possible.** 72 combinations of market and rule were tried before this one was chosen. Against all of them the result does not pass the test for luck, so the grade is *promising*. It becomes *proven* only if the days to come support it.
- **It does not work everywhere.** The same rule lost on gold and earned nothing on Bitcoin, Ether, Nvidia, Tesla and Apple.
- **Your cost may be higher.** The spread of a broker is often widest at the open.

After every trading day a job adds that day to `history/openings.json`. A result once written is never changed.

## Late prices

Futures from the free source are about ten minutes late, so ARX Arena uses the funds QQQ, IWM and SPY. If their prices are late too, the box refuses to say *go* and asks you to follow the rule on the chart of your broker.
