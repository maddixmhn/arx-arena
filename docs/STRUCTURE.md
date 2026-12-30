# Structure, volume and replay

**Structure** marks what ICT traders look for, by exact rules in `engine/structure.mjs`:

| Mark | Rule |
|---|---|
| Swing | A high (low) with 3 lower highs (higher lows) on both sides. Known only 3 bars later. |
| Break, turn | A close beyond the newest swing. With the trend it is a break, against it a turn. |
| Sweep | Price goes beyond a swing and closes back inside. |
| Gap | The low of a bar is above the high two bars before (or the mirror), by at least 0.1 average ranges. |
| Block | The last opposite bar before a break with a body of 1.5 average ranges or more. |

An event never changes when later bars arrive. A test holds this.

**Does it help?** Measured on 30 December 2026 on 12 market and time frame pairs (gold, silver, euro, pound, Bitcoin, Ether, S&P 500, Nasdaq), 5, 10 and 20 bars later: 2 of 360 checks beat an ordinary bar. That is what luck gives. So the marks are a map, not a signal, and the Structure box shows the count for your market.

**Volume** shows where the last 300 bars traded, the busiest price and the band with 70% of the volume. The volume inside a bar is spread evenly over its range; it is not a record of single trades.

**Replay** plays the past bar by bar. Long and Short are practice only, with 0.1% cost per trade. No order leaves the page.

**Drawings** are kept in your browser, for each market.
