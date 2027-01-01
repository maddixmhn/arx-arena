<p align="center"><img src="web/mark.svg" width="72" alt=""></p>
<h1 align="center">ARX Arena</h1>
<p align="center">Ten minutes a day: when to come, long or short, and when to close.</p>
<p align="center">
  <a href="https://github.com/maddixmhn/arx-arena/actions/workflows/check.yml"><img alt="check" src="https://github.com/maddixmhn/arx-arena/actions/workflows/check.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Apache-2.0" src="https://img.shields.io/badge/licence-Apache--2.0-0a0a0a"></a>
  <img alt="Node 22 or newer" src="https://img.shields.io/badge/node-22%2B-0a0a0a">
  <img alt="No packages to install" src="https://img.shields.io/badge/packages-0-0a0a0a">
</p>
<p align="center"><b>English</b> · <a href="README.fa.md">فارسی</a> · <a href="https://arx-arena.vercel.app/desk">Open the desk</a></p>

<p align="center"><img src="web/shots/today.webp" alt="The ten-minute trade with its clock, beside a chart, the calendar, the best hours, position size and a journal" width="100%"></p>

ARX Arena is an open trading terminal made of boxes, with an agent that works it for you. Its first box answers one question: **I have ten minutes today, what do I trade?**

It cannot place orders. It is research, not financial advice, and any trade can lose.

## The ten-minute trade

New York opens at 9:30. That is when the Nasdaq moves most: about three times its usual ten minutes. ARX Arena waits for the first five-minute candle and then leads you.

| Step | What it says |
|---|---|
| Before | A countdown, and a ring two minutes before |
| First 5 minutes | Wait. The high and low are forming |
| Ready | Long above the high, short below the low |
| Go | Side, entry, stop, size for your account, and the minute to close |
| Close | At the stop, or when the ten minutes are over |

On the 39 days it could be tested, up to 28 December 2026, the Nasdaq 100 won 27 and earned 0.25 R a trade after costs. **That is promising, not proven.** With so few days the true share can be anywhere from 54% to 81%, and luck is not ruled out. A job adds the result of every new day to [`history/openings.json`](history/openings.json), wins and losses alike. [How it was tested](docs/TEN-MINUTES.md)

## Start

```bash
git clone https://github.com/maddixmhn/arx-arena
cd arx-arena
node server.mjs
```

Open http://localhost:4600/desk. Node 22 is all you need. With Docker: `docker build -t arx-arena . && docker run -p 4600:4600 arx-arena`. Or use it [online](https://arx-arena.vercel.app/desk) and choose *Install* in the browser to keep it as an app on a phone, Mac, Windows or Linux.

## The agent

Write in English or Persian. It opens boxes, works things out and sets robots.

- *What should I trade in ten minutes today?*
- *Forecast gold weekly*
- *Tell me when bitcoin is below 45000*
- *حباب سکه چقدره؟*

It understands these orders without any key. For free talk, connect a model: 9router, Ollama, LM Studio, OpenRouter, Groq, OpenAI, xAI or any service in the OpenAI format. The key stays in your browser.

The chart keeps your drawings, marks market structure by exact rules, shows volume by price and replays the past with practice trades: [how it works, and what it is worth](docs/STRUCTURE.md). A drawn line can ring when the price crosses it, another market can be laid over the chart, and a desk can hold 2 to 8 charts: [how](docs/CHARTS.md).

## 31 boxes

Position size includes fees on both sides. Save a plan to the journal and enter its exit price when you close it. The journal groups closed results by tag, market and closing weekday. One R is the planned loss at the stop. The largest fall measures the drop from a peak in cumulative R. Records stay in this browser. Restoring a JSON backup replaces them. CSV is for spreadsheets.

Drag, size and save them on as many desks as you like.

<p align="center"><img src="web/shots/world.webp" alt="World desk: markets, chart with forecast cone, live order book, forecast, news, fear and greed" width="49%"> <img src="web/shots/iran.webp" alt="Iran desk: dollar, gold and coins of Tehran, the bubble of the coin, forecast, Persian news" width="49%"></p>

| | |
|---|---|
| **Trade** | Ten-minute trade, chart with 26 indicators and drawing, forecast, signal, best hours, position size, luck and ruin, journal |
| **Markets** | Screener, World, Iran, bubble of Tehran gold and coins, heat map, what moves together |
| **Crypto** | Live order book, trades, options with max pain, funding, fear and greed |
| **World** | SEC filings, news, calendar, US interest rates, economies since 2000, large traders, 100 years |
| **Tools** | Robots, library of 500 open projects, world clock, notes |

## The game

<p align="center"><img src="web/shots/arena.webp" alt="A chess board of the last 64 forecasts: white pieces were right, black pieces were wrong" width="100%"></p>

[A chess game against the market](https://arx-arena.vercel.app/arena). White is a team of learners that forecasts every bar before it closes. Black is a brain of the same strength that studies white and says when it will be wrong. The page shows the share right over the last 10, 25, 50, 100 and all bars, beside the usual answer.

What it shows so far: **how far** a price will move can be foreseen a little (55% to 58%, and 62% to 70% when white is surest, on hourly crypto). **Which way** hardly at all (50% to 52%). Every hour a machine writes new forecasts to the [`record`](https://github.com/maddixmhn/arx-arena/tree/record) branch before their result is known. [How the game works](docs/ARENA.md)

## Agents that never stop

<p align="center"><img src="web/shots/settings.webp" alt="The desk in glass, with the settings open" width="100%"></p>

The chat is on the left. On the right are the tools, your robots and four agents that wake by themselves: one looks for proven signals, one reads the news, one forecasts and marks itself, and one judges. Give your own agent a goal and a daily budget. The team also wakes on GitHub when your page is closed. And every part of the look is yours: seven designs, or your own. [How it works](docs/AGENTS-TEAM.md)

## The Seer

<p align="center"><img src="web/shots/seer.webp" alt="Possible futures of the coming year, as a fan of lines" width="100%"></p>

[The coming year, told as chances](https://arx-arena.vercel.app/seer). Thousands of futures are built from the real past. Sent back in time 190 times since 1926, its 90% range for the next year of the S&P 500 held 95% of the time. Each week its words are sealed in public and opened on their day. It also puts old Wall Street sayings to the test. [How it works](docs/SEER.md)

## Follow the best trader? Check first

<p align="center"><img src="web/shots/traders.webp" alt="Share of long-record traders, stars of the month and everyone who earned in the next period" width="100%"></p>

[The Traders page](https://arx-arena.vercel.app/traders) reads the public result of 48,927 futures accounts. The 100 best of the last month did **worse** than everyone in the week after: 40% earned, against 60%. Those with a long record did better: 78% against 48%. Paste an address and it tells a real record from one lucky hit. [What it can and cannot show](docs/TRADERS.md)

## Fair play

The game is only fair if small traders can see the tricks. [The Fair play page](https://arx-arena.vercel.app/fair) checks one market now for whale walls, spoofing and layering, hidden large orders, wash trading, pumps and dumps, stop runs and crowded positions. Each warning has a confidence, a plain reason and a way to protect yourself. Beside it, news of hacks, scams and enforcement by the SEC, CFTC and BaFin, with the coins you watch first. Warnings, not proof. [What each check does](docs/FAIR.md)

For CME futures and other venues, run the [collector](collector/README.md) on your own machine: CCXT, Databento and Tardis in one shape, kept in Parquet with Polars and DuckDB.

## Forecast

For any market and time frame ARX Arena gives the range the price should end in, nine times in ten, and shows how often that was true before. On eight markets the range for the next bar held 90% of the time. The *direction* is another matter: it was right about half the time, and the box says so. [The mathematics](docs/FORECAST.md)

## Robots on your own server

Robots on the page work while it is open. To run them day and night, save them from the Robots box and start:

```bash
TELEGRAM_TOKEN=... TELEGRAM_CHAT=... node robots.mjs robots.json   # or DISCORD_WEBHOOK=...
```

To keep them awake for free without a server, put them on Cloudflare: [`worker/index.js`](worker/index.js) wakes every two minutes.

## Use it from Claude, Codex, VS Code or OpenCode

```bash
claude mcp add arx-arena -- node services/stdio.mjs
```

26 tools, over MCP and a web API without keys: [docs/API.md](docs/API.md).

## Documentation

- [The ten-minute trade: rule, test and limits](docs/TEN-MINUTES.md)
- [The game against the market](docs/ARENA.md)
- [Agents that never stop, and settings](docs/AGENTS-TEAM.md)
- [The Seer](docs/SEER.md)
- [Following the best traders](docs/TRADERS.md)
- [How the forecast works](docs/FORECAST.md)
- [How a signal is tested](docs/METHOD.md)
- [Fair play: the checks and the intel sources](docs/FAIR.md)
- [The collector: CCXT, Databento, Tardis, Parquet](collector/README.md)
- [API and MCP](docs/API.md)
- [500 open-source trading projects, sorted by kind](docs/PROJECTS.md), updated once a month
- [Sources and licences](NOTICE.md)

## Licence

[Apache-2.0](LICENSE).

## [Live chart](web/live.html)

Open `/live` after starting the server. The robot marks completed five-minute BTC/USDT candles from Binance. The split counts higher and lower closes over 24 changes, skipping ties. Select a line to see why it matters. If updates stop, the last close stays on screen with its UTC time.
