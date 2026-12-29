"""Builds history/century.json from public records. Run: python3 scripts/build-history.py

Sources: S&P composite, monthly from 1871 (Robert Shiller) and gold, monthly from 1833, both from github.com/datasets.
Daily US market return from July 1926: Kenneth R. French data library. Only figures worked out from it are stored.
"""
import csv, io, json, pathlib, urllib.request, zipfile
from collections import defaultdict

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read()

BASE = "https://raw.githubusercontent.com/datasets/"
rows = list(csv.DictReader(io.StringIO(get(BASE + "s-and-p-500/main/data/data.csv").decode())))
gold = [(r["Date"], float(r["Price"])) for r in csv.DictReader(io.StringIO(get(BASE + "gold-prices/main/data/monthly.csv").decode())) if r["Price"]]
raw = zipfile.ZipFile(io.BytesIO(get("https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Research_Data_Factors_daily_CSV.zip")))
days = []
for line in raw.read(raw.namelist()[0]).decode("latin-1").splitlines():
    p = [x.strip() for x in line.split(",")]
    if len(p) >= 5 and len(p[0]) == 8 and p[0].isdigit():
        days.append((f"{p[0][:4]}-{p[0][4:6]}-{p[0][6:]}", (float(p[1]) + float(p[4])) / 100))

def falls(series, least):
    """Falls from a peak of at least `least`, with the low and the date the peak was reached again."""
    out, top, low = [], series[0], None
    for d, v in series:
        if v >= top[1]:
            if low and 1 - low[1] / top[1] >= least: out.append({"peak": top[0], "low": low[0], "back": d, "fall": round(low[1] / top[1] - 1, 4)})
            top, low = (d, v), None
        elif low is None or v < low[1]: low = (d, v)
    if low and 1 - low[1] / top[1] >= least: out.append({"peak": top[0], "low": low[0], "back": None, "fall": round(low[1] / top[1] - 1, 4)})
    return out

level, daily = 1.0, []
years, months = defaultdict(lambda: 1.0), defaultdict(lambda: 1.0)
for d, r in days:
    level *= 1 + r; daily.append((d, level)); years[d[:4]] *= 1 + r; months[d[:7]] *= 1 + r
full = {y: v - 1 for y, v in years.items() if y not in (days[0][0][:4], days[-1][0][:4])}
hold = {}
for n in (1, 21, 252, 1260, 2520, 5040):
    v = [level_ for _, level_ in daily]; x = [v[i] / v[i - n] - 1 for i in range(n, len(v))]; x.sort()
    hold[n] = {"gain_share": round(sum(a > 0 for a in x) / len(x), 4), "worst": round(x[0], 4), "middle": round(x[len(x) // 2], 4), "best": round(x[-1], 4)}
by_month = defaultdict(list)
for m, v in months.items(): by_month[int(m[5:])].append(v - 1)
sp = [(r["Date"], float(r["SP500"])) for r in rows if r["SP500"]]
last = {}
for d, p in sp: last[d[:4]] = p
ys = sorted(last)
data = {
    "us_market_daily": {
        "from": days[0][0], "to": days[-1][0], "days": len(days), "growth_of_1": round(level, 2),
        "yearly_average": round(level ** (252 / len(days)) - 1, 4), "up_days": round(sum(r > 0 for _, r in days) / len(days), 4),
        "years": {y: round(v, 4) for y, v in full.items()}, "up_years": round(sum(v > 0 for v in full.values()) / len(full), 4),
        "holding_days": hold, "falls": falls(daily, 0.2),
        "worst_days": [{"date": d, "change": round(r, 4)} for d, r in sorted(days, key=lambda x: x[1])[:15]],
        "best_days": [{"date": d, "change": round(r, 4)} for d, r in sorted(days, key=lambda x: -x[1])[:15]],
        "calendar_months": {m: {"average": round(sum(v) / len(v), 4), "up": round(sum(a > 0 for a in v) / len(v), 4), "count": len(v)} for m, v in sorted(by_month.items())},
        "note": "Return of all US shares with dividends, before costs and tax.",
    },
    "sp_monthly_since_1871": {"from": sp[0][0], "to": sp[-1][0], "price_change_by_year": {b: round(last[b] / last[a] - 1, 4) for a, b in zip(ys, ys[1:]) if b != ys[-1] or sp[-1][0][5:7] == "12"}, "falls": falls(sp, 0.25)},
    "gold_monthly_since_1833": {"from": gold[0][0], "to": gold[-1][0], "price_then": gold[0][1], "price_now": gold[-1][1], "falls": falls(gold, 0.25),
        "note": "The price was fixed by law for most of the time before 1971."},
}
pathlib.Path(__file__).parent.parent.joinpath("history/century.json").write_text(json.dumps(data, indent=1) + "\n")
u = data["us_market_daily"]; print({k: u[k] for k in ("from", "to", "days", "growth_of_1", "yearly_average", "up_days", "up_years", "holding_days")}); print(sorted(u["falls"], key=lambda f: f["fall"])[:5]); print(u["worst_days"][:3])
