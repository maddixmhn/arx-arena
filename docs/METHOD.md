# How a signal is tested

1. **Finished bars only.** The bar that is still moving never gives a signal. A test cuts the history at several points and checks that no strategy changes its past.
2. **Every signal is replayed.** In at the next open. Out at the stop (1.5 ATR), the target (3 ATR) or after 30 bars. If one bar touches both, the stop counts. A gap through the stop costs what it would have cost.
3. **Costs are taken off.** From 0.02% for currencies to 0.2% for crypto, for the round trip.
4. **Then it must pass all of these:**
   - at least 30 past trades
   - a gain over the whole past
   - a gain in the newest 30% of its trades
   - better than entering again and again in the same direction, because a rising market lifts every buyer
   - less than a 0.25% chance of being luck. That is 5% shared between the 20 ideas tried
5. **If proven signals disagree, there is no trade.**

On 25 random price series, 500 ideas in all, at most 2 may pass. The test suite checks it.

## What it does not tell you

- The share of trades won is a count of the past, not the chance of the next trade. Markets change.
- Prices of shares that no longer exist are not in the lists, so tests on today's well-known shares look better than they should.
- The plan is fixed. Another stop or target would give other results.
- A target twice as far as the stop pays with fewer than half of the trades won, so 46% can be good and 60% can be bad.
