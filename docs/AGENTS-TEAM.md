# Agents that never stop, and settings

## The team

Four agents live in the bar on the right. Each wakes by itself, does one job, writes a short note and sleeps.

| Agent | Wakes every | Job |
|---|---|---|
| Scout | 10 minutes | Looks at every market for a rule that has proven itself |
| Reader | 10 minutes | Reads the news and the calendar, and warns before big events |
| Caller | 15 minutes | Says where Bitcoin will be in an hour, then checks itself |
| Judge | 5 minutes | Hears the others and says what to do now |

They need no key. Every one has a switch.

**Your own agent** has a goal in your words, a time to wake and a number of times a day it may think. It needs a connected model: open weights on your own computer, your 9router, or any service that speaks the OpenAI format. If one model does not answer, the next takes over. An agent that works by itself can read everything and change nothing. No agent can place an order.

## What keeps them going

- The state is written down after every round. A reload or a crash loses nothing.
- An agent in trouble does not stop the others. It tries again soon, then more slowly.
- Two open pages do not wake them twice.
- When the page is closed, GitHub wakes the same four about once an hour and writes to `team.json` in the [`record`](https://github.com/maddixmhn/arx-arena/tree/record) branch. Your own agents work only while a page is open.
- Robots with alerts on Telegram or Discord can live on Cloudflare: see [`worker/`](../worker/index.js).

Goals, waking by itself, budgets and recovery are ideas also found in [Omega](https://github.com/future-agi/omega) (Apache-2.0) and [Paperclip](https://github.com/paperclipai/paperclip) (MIT). No code of theirs is used. If you need a whole company of agents with tools of their own, use one of them beside ARX Arena through its [MCP address](API.md).

## Settings

Seven ready designs, and every part can be changed: light, button colour, background or your own picture, contrast, candles and their shape, corners, space, glass, lines, shadow, font, size, motion, the side of the chat, its width, the clock and the sound. Changes show at once and can be undone. Keep your own designs, write CSS, and take everything with you in one file. The file has no keys in it, and CSS in a file from someone else is not used.

You can also say it: "glass theme", "تم روشن".

The idea of ready designs with everything adjustable comes from ZedSecure, the VPN that ARX VPN is built on.
