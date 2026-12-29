// Finds the trading projects people use most and writes docs/PROJECTS.md. Needs GITHUB_TOKEN. Runs once a month.
import fs from 'node:fs';

const KINDS = [
  ['AI agents and skills', /agent|llm|gpt|claude|mcp\b|skill|copilot|chatbot/i], ['Terminals and charts', /chart|terminal|dashboard|visuali[sz]|tui\b|candlestick/i], ['Backtesting and engines', /backtest|engine|framework|platform|simulat/i],
  ['Bots and execution', /\bbots?\b|market.?mak|arbitrage|execution|grid|hft|high.frequency/i], ['Indicators and analysis', /indicator|technical.analysis|ta-lib|pattern|smart.money|order.?flow/i], ['Data and APIs', /data|api\b|sdk|client|websocket|exchange|scrap/i],
  ['Quant, risk and portfolio', /quant|portfolio|risk|option|pricing|factor|statistic/i], ['Machine learning', /learning|neural|forecast|predict|time.series|reinforcement/i], ['Learning and lists', /awesome|course|book|tutorial|resources|curated|learn/i],
];
const ASK = ['topic:algorithmic-trading', 'topic:trading', 'topic:quantitative-finance', 'topic:trading-bot', 'topic:technical-analysis', 'topic:backtesting', 'topic:stock-market stars:>100', 'topic:algotrading', 'topic:trading-strategies', 'topic:quantitative-trading', 'topic:order-book', 'topic:portfolio-optimization', 'topic:crypto-trading', 'topic:tradingview', 'trading agent llm in:name,description stars:>50', 'claude trading skill in:name,description stars:>5', 'trading mcp in:name,description stars:>20', 'topic:financial-data stars:>50'];
const about = /trad|quant|financ|stock|market|backtest|portfolio|invest|candlestick|forex|exchange|broker|hedge|ticker|option|orderbook|order.book|crypto.*(bot|data|price)|ohlc/i, not = /\bminer|mining|wallet|blockchain node|billing|accounting|personal finance|casino|gambl|tarkov|pokemon|steam|fivem|osrs|path of exile/i;
const found = new Map();
for (const q of ASK) {
  const r = await fetch(`https://api.github.com/search/repositories?${new URLSearchParams({ q, sort: 'stars', per_page: 100 })}`, { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'arx-arena' } });
  if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${q}`);
  for (const x of (await r.json()).items) {
    const text = `${x.name} ${x.description || ''} ${x.topics.join(' ')}`;
    if (!x.archived && !x.fork && about.test(`${x.name} ${x.description || ''}`) && !not.test(text)) found.set(x.full_name, { name: x.full_name, stars: x.stargazers_count, licence: x.license?.spdx_id === 'NOASSERTION' ? 'see project' : x.license?.spdx_id || 'none', pushed: x.pushed_at.slice(0, 10), about: (x.description || '').replace(/[|\s]+/g, ' ').slice(0, 140), kind: (KINDS.find(([, re]) => re.test(`${x.name} ${x.description || ''}`)) || ['Other'])[0] });
  }
  await new Promise((ok) => setTimeout(ok, 700));
}
const top = [...found.values()].sort((a, b) => b.stars - a.stars).slice(0, 500), kinds = [...KINDS.map(([k]) => k), 'Other'];
const cell = (s) => s.replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;')).replace(/([\[\]`*_])/g, '\\$1');
fs.writeFileSync(new URL('../docs/PROJECTS.md', import.meta.url), `# ${top.length} trading projects\n\nThe open-source trading projects with the most stars on GitHub, sorted by kind. This is a map, not a list of what ARX Arena contains; what we use is in [NOTICE](../NOTICE.md). A licence of "none" means the code may be read but not reused.\n\nUpdated ${new Date().toISOString().slice(0, 10)} by \`scripts/projects.mjs\`, once a month.\n${kinds.map((k) => { const l = top.filter((x) => x.kind === k); return l.length ? `\n## ${k} (${l.length})\n\n| Project | Stars | Licence | Last change | About |\n|---|---:|---|---|---|\n${l.map((x) => `| [${x.name}](https://github.com/${x.name}) | ${x.stars.toLocaleString('en-US')} | ${x.licence} | ${x.pushed} | ${cell(x.about)} |`).join('\n')}\n` : ''; }).join('')}`);
console.log(top.length, 'of', found.size, Object.fromEntries(kinds.map((k) => [k, top.filter((x) => x.kind === k).length])), 'least stars', top.at(-1).stars);
