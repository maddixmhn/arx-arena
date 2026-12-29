<p align="center"><img src="web/mark.svg" width="72" alt=""></p>
<h1 align="center">TradeLab</h1>
<p align="center">Every market on one screen. Signals that had to prove themselves first.</p>
<p align="center">
  <a href="https://github.com/maddixmhn/tradelab/actions/workflows/check.yml"><img alt="check" src="https://github.com/maddixmhn/tradelab/actions/workflows/check.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Apache-2.0" src="https://img.shields.io/badge/licence-Apache--2.0-006fd6"></a>
  <img alt="Node 22 or newer" src="https://img.shields.io/badge/node-22%2B-0a7d52">
  <img alt="No packages to install" src="https://img.shields.io/badge/packages-0-0b0c0f">
</p>
<p align="center"><b>English</b> · <a href="README.fa.md">فارسی</a> · <a href="https://tradelab-eosin.vercel.app/desk">Open the desk</a></p>

<p align="center"><img src="web/shots/desk.webp" alt="The TradeLab desk: chart with entry, stop and target, the decision, and the evidence for each strategy" width="100%"></p>

TradeLab is a trading research desk that runs in the browser. Pick a market and it answers **long**, **short** or **no trade**, and shows the past trades behind the answer. Most of the time the answer is no trade, because most ideas do not survive the test.

It cannot place orders. It is research, not financial advice.

## Quick start

```bash
git clone https://github.com/maddixmhn/tradelab
cd tradelab
node server.mjs
```

Open http://localhost:4600/desk. There is nothing to install besides Node. With Docker: `docker build -t tradelab . && docker run -p 4600:4600 tradelab`.

## What you get

| | |
|---|---|
| **One screen** | 17 markets in a list, and any other share, currency or crypto pair by name. From one second to one year per bar |
| **Proof** | 10 strategies, long and short, replayed on the whole past of the market with costs. [How it works](docs/METHOD.md) |
| **A plan** | Entry, stop, target, position size, share of past trades won and its 95% range |
| **A century** | US shares by day since July 1926, the S&P since 1871, gold since 1833 |
| **Robots** | Six, one job each, and a watch that tells you when a proven signal appears |
| **Your AI** | An assistant beside the chart, on the model you choose. The key stays in your browser |

<p align="center"><img src="web/shots/century.webp" alt="Return of US shares in each year since 1927, and every great fall" width="49%"> <img src="web/shots/robots.webp" alt="Six robots with their results on Apple" width="49%"></p>

## Models

In the desk, choose **Connect AI** and give the address of any service that speaks the OpenAI format: 9router, Ollama, LM Studio, OpenRouter, OpenAI or your own server. The service must allow calls from the page. For Ollama, start it with `OLLAMA_ORIGINS` set to the address of your desk.

## Use it from Claude, Codex, VS Code or OpenCode

```bash
claude mcp add tradelab -- node services/stdio.mjs
```

Then ask: *Is there a proven signal on gold today?* The other apps and the web API are in [docs/API.md](docs/API.md).

## Architecture

<p align="center"><img src="assets/architecture.svg" alt="The desk and AI apps call the web API and MCP, which share one engine that reads prices and the century of history" width="100%"></p>

One engine in plain JavaScript, behind a web API and an MCP server. Each part can run alone.

## Robots and skills

| Robot | Job |
|---|---|
| Scout | Reads prices |
| Quant | Tests 10 strategies, long and short |
| Doubter | Looks for reasons to stay out |
| Risk | Measures the bad days |
| Historian | Compares with a century |
| Judge | Gives the answer |

`skills/market-history` teaches an AI agent to answer long-term questions from the records instead of memory.

## Documentation

- [How a signal is tested, and what that does not tell you](docs/METHOD.md)
- [API and MCP](docs/API.md)
- [500 open-source trading projects, sorted by kind](docs/PROJECTS.md), updated once a month
- [What TradeLab uses, and the licences](NOTICE.md)

## Licence

[Apache-2.0](LICENSE).
