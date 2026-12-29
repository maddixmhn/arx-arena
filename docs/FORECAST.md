# The forecast

It has two parts, and they are not equally good.

## The range

"The next bar ends between these two prices, nine times in ten."

1. The size of the coming move is estimated from recent bars, newer ones counting more. Both closes and the high and low of each bar are used (EWMA and Parkinson).
2. ARX Arena looks at how large past moves were compared with that estimate, and takes the width that would have held 90% of them.
3. After every bar the width is corrected: a miss makes the next range wider, a hit slightly narrower. This is adaptive conformal prediction, and it is why the share stays near 90% when a market changes its mood.

On eight real markets, using only what was known at each bar:

| Ahead | Held |
|---|---|
| 1 bar | 89.9% to 90.0% |
| 5 bars | 89.3% to 89.8% |
| 20 bars | 87.4% to 90.5% |

The box shows the same figure for the market you are looking at.

## The direction

Three forecasters vote: how often the market usually rises, a logistic regression that learns after each bar, and the 40 past moments most like this one. Votes count more when they were right before (Hedge).

It was right 48% to 55% of the time for the next bar, about as good as always saying the same thing. Nobody can give the direction with 90% certainty, and a tool that claims it is not telling the truth.

## What to do with it

Use the range to place a stop outside ordinary noise and to see whether a target is realistic in the time you have. Do not enter a trade because of the direction.

The code is `engine/forecast.mjs` and the tests are `tests/forecast.test.mjs`.
