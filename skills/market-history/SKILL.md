---
name: market-history
description: Use for questions about how markets behaved over long periods - crashes, recoveries, seasons, holding times, gold against shares - or before giving a view that leans on "usually" or "historically".
---

# A century of market history

The facts are in `history/century.json`, or the `history` tool of the ARX Arena MCP server. Read them; do not answer from memory.

| Part | Covers |
|---|---|
| `us_market_daily` | All US shares with dividends, by day since 1 July 1926 |
| `sp_monthly_since_1871` | S&P composite, price only, by month |
| `gold_monthly_since_1833` | Gold in dollars. The price was fixed by law for most of the time before 1971 |

## Rules

1. Give the period and the number of cases with every figure: "18 of 20 years" says more than "90%".
2. Set a win share beside the plain one. Shares rose on 55% of days, so a method that is right 55% of the time has shown nothing.
3. Do not mix price only with dividends included.
4. History gives ranges, not dates. Never turn an average into a forecast for one day.
5. For a trade now, call `signal`. If it says no trade, that is the answer.
