# API and MCP

All answers are JSON. No key is needed. Errors are `{"error": "..."}` with status 400 for a wrong question and 502 when a price source is down.

| Address | Answers |
|---|---|
| `GET /api/today` | The ten-minute trade: the step now, side, entry, stop, when to close, and the past |
| `GET /api/seer?symbol=^GSPC` | The coming year in chances, with its record |
| `GET /api/sayings` | Old sayings of Wall Street, tested |
| `GET /api/arena?symbol=BTCUSDT&frame=1h&question=direction` | The game against the market: next forecast and share right over 10, 25, 50, 100 and all. `question` is `direction` or `size` |
| `GET /api/hours?symbol=^IXIC&minutes=10` | Times of day when a market moves most |
| `GET /api/forecast?symbol=BTCUSDT&frame=1h` | The 90% range and the direction, with their record |
| `GET /api/markets` | Markets, time frames, strategies |
| `GET /api/candles?symbol=BTCUSDT&frame=1h&count=500` | Prices, with the moving bar apart |
| `GET /api/signal?symbol=^GSPC&frame=1d&account=10000&risk=1` | Long, short or no trade, with the evidence for all 20 ideas |
| `GET /api/scan?frame=1d` | The signal of every listed market |
| `GET /api/history?part=us_market_daily` | A century in figures |
| `GET /api/news?topic=crypto` | `markets`, `crypto`, `economy` or `iran` |
| `calendar` `options` `funding` `book` `mood` | Events, options, funding, order book, fear and greed |
| `rates` `economy` `positions` `find` | US yields, countries, large traders, search. `GET /api` lists every input |
| `GET /api/screen?rsiAbove=50&ema200=above` | All listed markets, latest closed day. Combine strict rsiAbove and rsiBelow (14 days), ema50 and ema200 (above or below), nearHigh (maximum percent below the 52-week high), volume (minimum multiple of the prior 20 days’ mean), change (minimum daily percent), trend (up or down). Missing data returns no answer. |
| `GET /api/filings?symbol=AAPL` | Latest ten SEC filings of a US company. 29 large companies by ticker, every other one by its CIK number. |
| `GET /api/fair?symbol=BTCUSDT&frame=5m&snapshots=4` | Fair play: whale walls, spoofing, hidden orders, wash trading, pumps, stop runs and crowding, each with a confidence and a reason. Takes about six seconds: it reads the book several times. [docs/FAIR.md](FAIR.md) |
| `GET /api/intel?watch=BTC,ETH,uniswap&days=30&kind=hack` | Hacks, scams, manipulation, enforcement and exchange incidents, watched coins first |
| `POST /api/mcp` | The same 26 as MCP tools, over streamable HTTP. Each answer also comes as `structuredContent`, and is kept as long as the web cache keeps it |

Time frames: `1s` `1m` `5m` `15m` `1h` `4h` `1d` `1w` `1mo` `1y`. `1s` and `4h` are for crypto only.

## Add it to your AI

```bash
# Claude Code, from this folder
claude mcp add arx-arena -- node services/stdio.mjs
# Codex
codex mcp add arx-arena -- node "$PWD/services/stdio.mjs"
```

VS Code, `.vscode/mcp.json`:

```json
{ "servers": { "arx-arena": { "type": "stdio", "command": "node", "args": ["${workspaceFolder}/services/stdio.mjs"] } } }
```

OpenCode, `opencode.json`:

```json
{ "mcp": { "arx-arena": { "type": "local", "command": ["node", "services/stdio.mjs"] } } }
```

Without installing anything: `https://arx-arena.vercel.app/api/mcp`. On your own server, use its address.
