# Alerts, compare and layouts

**Alert on a line.** Draw a level, a trend line, a ray or an endless line and press Alert. Click a drawing first to choose it; otherwise the newest one counts. The alert follows a sloped line bar by bar, as it looks on the chart. A trend line stops at its end. The alert is a robot: it works while the page is open, or day and night on your own server with `node robots.mjs`. It looks once a minute, so a touch that is over within the minute can be missed. Moving the drawing later does not move the alert; set it again.

**Compare.** Choose a market under Compare. Its line starts at the price of the first bar in view, so both begin together at the left edge, and the text shows its change since there. Scroll and the start moves with you. When the other market is closed, its last price stays. A bar never uses a price that came later.

**Layouts.** Add a box, then Chart layouts: 2, 3, 4, 6 or 8 charts, each with its own market, or one market in four time frames. They open on a new desk; the old ones stay. In a narrow chart the tools are behind one button.

Rules and tests: `web/chart-core.js`, `web/robot-core.js`, `tests/chart.test.mjs`.
