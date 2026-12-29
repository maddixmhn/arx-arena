# Arena crew runtime

Reviewed 29 December 2026. Eight entries came from the local agents list. OpenClaw, TradingAgents and both vendor SDKs were added explicitly. The links point to upstream project documentation, the latest release seen for each repository and its advisory page. Monorepos can publish an individual package as their latest release. GitHub's repository size field is in KiB and includes history. It says little about browser download size. The Vibe size lookup failed. “None listed” covers only that repository's published advisories. It says nothing about dependencies or unreported issues. Local runs need a compatible model and hardware.

| Project | Licence | Tools | Memory | MCP | Several agents | Without paid API | Repo KiB | Release seen | Security report example |
|---|---|---|---|---|---|---|---:|---|---|
| [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | MIT source, asset exception | shell, plugins | durable notes | yes | delegation | local endpoint | 1916239 | [v1.1.2](https://github.com/NousResearch/hermes-agent/releases/tag/v1.1.2) | [GHSA-mcfc-hp25-cjv7](https://github.com/NousResearch/hermes-agent/security/advisories) |
| [openclaw/openclaw](https://github.com/openclaw/openclaw) | MIT | gateway, browser | workspace files | yes | subagents | Ollama | 23963210 | [v2026.12.22](https://github.com/openclaw/openclaw/releases/tag/v2026.12.22) | [GHSA-pw3x-g8v8-fvj2](https://github.com/openclaw/openclaw/security/advisories) |
| [TauricResearch/TradingAgents](https://github.com/TauricResearch/TradingAgents) | Apache-2.0 | market feeds | decision records | unclear | analyst graph | Ollama | 11790 | [v1.0.4](https://github.com/TauricResearch/TradingAgents/releases/tag/v1.0.4) | [none listed](https://github.com/TauricResearch/TradingAgents/security/advisories) |
| [HKUDS/Vibe-Trading](https://github.com/HKUDS/Vibe-Trading) | MIT | research, tests | workspace | server | multi-role, concurrency unclear | local support unverified | unknown (4,843 commits) | [v0.1.21](https://github.com/HKUDS/Vibe-Trading/releases/tag/v0.1.21) | [GHSA-5rmq-chc7-m22f](https://github.com/HKUDS/Vibe-Trading/security/advisories) |
| [openai/openai-agents-js](https://github.com/openai/openai-agents-js) | MIT | functions, guardrails | sessions | yes | parallel runs | custom model | 45859 | [@openai/agents-extensions@0.25.0](https://github.com/openai/openai-agents-js/releases/tag/@openai/agents-extensions@0.25.0) | [none listed](https://github.com/openai/openai-agents-js/security/advisories) |
| [anthropics/claude-agent-sdk-python](https://github.com/anthropics/claude-agent-sdk-python) | MIT wrapper, separate CLI terms | files, shell, hooks | resume session | yes | subagents | requires authorized backend | 2708 | [v0.2.205](https://github.com/anthropics/claude-agent-sdk-python/releases/tag/v0.2.205) | [GHSA-h4mw-j7qp-8mwm](https://github.com/anthropics/claude-agent-sdk-python/security/advisories) |
| [google/adk-python](https://github.com/google/adk-python) | Apache-2.0 | functions, OpenAPI | session and memory services | yes | ParallelAgent | local adapter | 102943 | [v2.17.1](https://github.com/google/adk-python/releases/tag/v2.17.1) | [none listed](https://github.com/google/adk-python/security/advisories) |
| [ag2ai/ag2](https://github.com/ag2ai/ag2) | Apache-2.0 | functions, code | conversation history | yes | group chat, async | Ollama | 625601 | [v1.4.4](https://github.com/ag2ai/ag2/releases/tag/v1.4.4) | [GHSA-jffg-pp8h-952r](https://github.com/ag2ai/ag2/security/advisories) |
| [bytedance/deer-flow](https://github.com/bytedance/deer-flow) | MIT | sandbox, skills | long-term memory | yes | subagents | compatible local backend | 136440 | [v2.2.0](https://github.com/bytedance/deer-flow/releases/tag/v2.2.0) | [none listed](https://github.com/bytedance/deer-flow/security/advisories) |
| [deepset-ai/haystack](https://github.com/deepset-ai/haystack) | Apache-2.0 | components, retrieval | stores | integration | async pipelines | Ollama integration | 586544 | [v3.6.0](https://github.com/deepset-ai/haystack/releases/tag/v3.6.0) | [GHSA-hx9v-6r9f-w677](https://github.com/deepset-ai/haystack/security/advisories) |
| [QwenLM/qwen-code](https://github.com/QwenLM/qwen-code) | Apache-2.0 | code, shell | project context | yes | teams | compatible endpoint | 2187208 | [sdk-typescript-v0.1.64](https://github.com/QwenLM/qwen-code/releases/tag/sdk-typescript-v0.1.64) | [none listed](https://github.com/QwenLM/qwen-code/security/advisories) |
| [FoundationAgents/MetaGPT](https://github.com/FoundationAgents/MetaGPT) | MIT | role actions | role memory | unclear | role teams | Ollama | 184037 | [v0.8.1](https://github.com/FoundationAgents/MetaGPT/releases/tag/v0.8.1) | [none listed](https://github.com/FoundationAgents/MetaGPT/security/advisories) |

## Choice

Use [OpenAI Agents JS core](https://github.com/openai/openai-agents-js/tree/main/packages/agents-core) for optional model runs. Its custom model interface lets a browser use the same transport, limits and failure handling as Desk. A run can finish in one turn without shell access, a Python process, hosted tracing or an MCP server. ADK has explicit parallel orchestration, but needs a separate runtime here. Hermes and OpenClaw bring useful durable workspaces and much broader permissions than these five jobs need. The Claude wrapper also depends on the CLI. This ranking applies to Arena's browser and permission constraints.

Borrow the [TradingAgents](https://github.com/TauricResearch/TradingAgents) analyst and opposing-case roles. The engine computes the invalidating close independently. The selector receives that case alongside the analyst's observation. Only a supplied fact may reach the page. No upstream implementation was copied. This is a narrow adaptation of the debate pattern, without a trading executor.

## Optional build

The default checkout uses the engine and, on explicit request, direct model selection. No SDK ships in it. For the SDK path use an isolated build with @openai/agents-core 0.25.0, its peer dependencies and esbuild available. From the project root run

```sh
esbuild scripts/crew-sdk.mjs --bundle --platform=browser --format=esm --outfile=web/harness.js --legal-comments=inline
```

This replaces the fallback module in that build only. Preserve third-party licences before distributing a bundle. No optional build was installed or verified here.

## Controls and boundaries

Open /live or /live?lang=fa. Select a name to show its controls. An absent robot returns when called. Undo restores the previous action, including the saved note. History lasts for this page visit. Changing feeds requests fresh closed bars. A comparison uses matching timestamps. The trend test checks whether the next close continues the last move. It skips flat predictors and counts a flat outcome as a miss. It measures direction only, before any costs.

Settings → Router reads Desk's browser list. Put the preferred endpoint first. Small handles routine checks, large handles the critic, risk and Desk chat. Anthropic uses Messages for text only. Local detection probes only the three listed loopback endpoints when Settings opens. CORS and browser network permissions still apply. No model is selected automatically. A test calls each distinct configured model. Daily counters use UTC, per address in this browser. Failed requests count. Estimates use the entered flat rate per attempt, not provider billing. Clearing site data clears limits and credentials. Use only a trusted browser profile and trusted providers. Scripts on this origin can access browser storage.

For browser checks run the live mode of scripts/shots.mjs against the local server. To inspect layout offline, run node scripts/crew-preview.mjs and open crew-demo.html with ?lang=en or ?lang=fa. It embeds synthetic fixtures and disables network calls. Do not configure real providers in the preview.
