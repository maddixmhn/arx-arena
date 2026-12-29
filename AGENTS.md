# For agents working here

- Test: `npm test`. Run: `node server.mjs`. Pictures: `node scripts/shots.mjs <chrome> web/shots`.
- `engine/` has no input or output except `data.mjs`. A strategy reads only the bar itself and older bars.
- Do not loosen a rule in `engine/evidence.mjs` to get more signals.
- Never add order placement, account keys or a promise of profit.
- Every figure in the texts comes from `history/century.json` or a test.
- No packages. Plain words, short sentences.
