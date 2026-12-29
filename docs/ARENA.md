# The Arena

A game against the market. Before each bar white says what will happen. Then the market moves, and the answer goes on the board: a white piece when it was right, a black one when it was wrong.

## Two questions

- **Up or down:** will the next bar close higher?
- **Big or small:** will it move more than the middle of the last 100 moves?

## White

A team of learners. Rider follows the trend, Returner waits for a stretched price to come back, Breaker watches the edges of the range, Crowd reads the volume, Clock knows the hours, Monk uses four facts, Scholar and Student see everything and learn at different speeds. Each answers with a chance and learns from every result. The word of a player counts more when it has been right (Hedge).

## Black

A brain of the same kind, on the same bars. It does not forecast the price: it studies white and says when white will be wrong. White may listen to it, and does so only as far as this has helped before. Both have a rating that moves after each bar, like in chess (Elo). Whoever gave the better chance wins the bar.

## Fair play

- A player answers first and learns afterwards. A test changes all later bars and checks that no earlier answer moves.
- On pure chance white must find nothing. That is a test too.
- Each share is shown beside the *usual answer*: what you would get by always saying what happened most often until then.

## What it shows

5,000 bars each, 28 December 2026:

| Market | Up or down | Usual | Big or small | Surest fifth |
|---|---|---|---|---|
| Bitcoin, 1 hour | 52.3% | 49.4% | 58.4% | 69.9% |
| Ether, 1 hour | 51.7% | 49.3% | 57.4% | 68.8% |
| Solana, 1 hour | 51.8% | 49.8% | 56.4% | 63.3% |
| Bitcoin, 1 minute | 50.8% | 49.9% | 54.1% | 57.3% |
| Nasdaq 100, 1 day | 54.4% | 54.6% | 56.4% | 65.2% |
| Gold, 1 day | 53.1% | 52.9% | 52.1% | 54.7% |

How far can be foreseen a little. Which way, hardly. A lead of two points is not a profit: costs are often larger than such a move.

## What was tried and dropped

- **Currencies by day looked 72% right.** The source gives their daily close from the start of the day, so the next bar was already half known. With true closes it is 50%.
- **Buying against selling volume, and Bitcoin as a leader for other coins,** did not help on 20,000 bars of 1, 5, 15 and 60 minutes.

## The public record

The page replays the past. A replay can fool its maker, so once an hour a job also writes real forecasts to the branch [`record`](https://github.com/maddixmhn/arx-arena/tree/record): market, chance, time, and only later the result. The time of each commit shows that the forecast came first. Forecasts that would be late in their bar are not written.

The code is `engine/arena.mjs`, `scripts/arena-record.mjs` and `tests/arena.test.mjs`.
