"""Daily Parquet files written with Polars and read with DuckDB (both MIT).

Layout: <root>/<kind>/venue=<venue>/symbol=<symbol>/date=<YYYY-MM-DD>/part-<first time>.parquet
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path

KINDS = ("book", "trade", "order", "bar")


def _safe(x: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", str(x))


class Store:
    def __init__(self, root):
        self.root = Path(root)

    def write(self, kind: str, venue: str, symbol: str, rows: list[dict]) -> list[Path]:
        import polars as pl  # optional: pip install "arx-collector[store]"
        if kind not in KINDS:
            raise ValueError(f"kind must be one of {KINDS}")
        by_day: dict[str, list[dict]] = {}
        for r in rows:
            by_day.setdefault(datetime.fromtimestamp(r["time"] / 1000, timezone.utc).strftime("%Y-%m-%d"), []).append({k: v for k, v in r.items() if k not in ("venue", "symbol")})
        paths = []
        for day, part in sorted(by_day.items()):
            folder = self.root / kind / f"venue={_safe(venue)}" / f"symbol={_safe(symbol)}" / f"date={day}"
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / f"part-{part[0]['time']}.parquet"
            pl.DataFrame(part).write_parquet(path)
            paths.append(path)
        return paths

    def query(self, kind: str, sql: str = "SELECT * FROM data ORDER BY time", params=None) -> list[dict]:
        """Runs SQL over every file of one kind, seen as the table `data`, with venue, symbol and date columns."""
        import duckdb
        if kind not in KINDS:
            raise ValueError(f"kind must be one of {KINDS}")
        files = str(self.root / kind / "**" / "*.parquet").replace("'", "''")
        con = duckdb.connect()
        try:
            con.execute(f"CREATE VIEW data AS SELECT * FROM read_parquet('{files}', hive_partitioning = true, union_by_name = true)")
            cur = con.execute(sql, params or [])
            names = [d[0] for d in cur.description]
            return [dict(zip(names, row)) for row in cur.fetchall()]
        finally:
            con.close()
