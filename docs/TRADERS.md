# Following the best traders

Apps and exchanges show the profits of their best traders and invite you to follow. ARX Arena asks one question first: **do winners keep winning?**

## Where the numbers come from

Hyperliquid, an exchange for futures, publishes the result of every account it lists. Once a day a job reads all of them. No screenshots, no claims.

## What it found

48,927 accounts, 29 December 2026:

| Group, chosen by earlier results | Earned in the next period | All accounts |
|---|---|---|
| The 100 with the most profit before this month | 78% this month | 48% |
| The 100 best of the month before this week | **40%** this week | 60% |

- A long record said something. A hot month said nothing good: its stars did worse than everyone.
- Only 42% of all accounts are in profit since their first day.
- Of the 40 largest earlier winners who still trade, 19 have a real record. The others owe it to one month, earn too little on each trade to be followed, gave half of it back, are too young, or have lost since.

## How an account is judged

| Verdict | Rule |
|---|---|
| Losing | No profit in all |
| Too young | Less than 180 days |
| Cannot be followed | Earns less than 0.065% of what it trades. A follower pays about that: a fee of 0.045% and a later price |
| One hit | More than 60% of the profit from one month |
| Gave it back | Fell by more than half from its best profit |
| Real record | None of these, and profit in at least 55% of months |
| Uneven | The rest |

## What this does not show

- One month is a short test, and the whole market may have helped one side. So groups are also written down **before** their result in the `record` branch and marked a week later.
- An account that is empty may have left the list, which makes the past look better than it was.
- One person can win here and lose elsewhere. Large accounts often hold shorts to protect something else.
- A follower enters later than the trader. The real result is worse than the one shown.

## Other platforms

FOMO and others show leaders by profit over a day, a week, a month and all time. They do not open every account for checking in this way, so this page cannot judge them. Its four questions still work: the whole account, half a year or more, most months good, and something left after your costs.

The code is `web/trader-core.js`, `scripts/traders-record.mjs` and `tests/traders.test.mjs`.
