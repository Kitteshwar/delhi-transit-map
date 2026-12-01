#!/usr/bin/env python3
"""The fare tables of the two lines whose fares are not DMRC's distance slabs: the Airport Express
(LN10) and Rapid Metro Gurugram (LN11). Asks DMRC's journey planner for every pair of stations on
each, on a weekday and a Sunday, and writes data/fares.json: {"LN10": {"NDI APOT": 64, ...}, ...},
one fare per pair (the planner gives the same both days). A pair the planner prices at 0 (it does
so for Sector 55-56 to Phase 1, a 4 km ride) is left out, so the page says it has no fare for it.

Other lines' fares need no table: see web/fare.js.
"""
import argparse
import itertools
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from extract_dmrc_network import HERE, Api

LINES = ("LN10", "LN11")
DAYS = ("2026-12-02T12:00:00.000", "2026-12-06T12:00:00.000")  # a Wednesday and a Sunday


def stations(track_dir, code):
    """The line's station codes in order, from its first pattern's forward stops."""
    fs = json.loads((track_dir / f"{code}.geojson").read_text())["features"]
    stops = sorted((f["properties"] for f in fs if f["properties"]["kind"] == "stop" and f["properties"]["direction"] == "forward"
                    and f["properties"].get("pattern", 0) == 0), key=lambda st: st["seq"])
    return list(dict.fromkeys(st["code"] for st in stops))


def table(answers):
    """{"A B": fare} from {(a, b): [fare per day]}: pairs priced the same every day and above 0.
    Raises when the days differ, which the page's tables cannot hold."""
    out = {}
    for (a, b), fares in answers.items():
        if len(set(fares)) > 1:
            raise ValueError(f"{a}-{b}: the fare changes with the day ({fares})")
        if fares[0]:
            out[f"{a} {b}"] = fares[0]
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--out", type=Path, default=HERE / "data" / "fares.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "dmrc")
    ap.add_argument("--max-age-hours", type=float, default=24 * 30)
    args = ap.parse_args(argv)
    api = Api(args.cache_dir, args.max_age_hours * 3600)
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "source": "DMRC journey planner, least-distance routes"}
    for code in LINES:
        pairs = list(itertools.combinations(stations(args.track_dir, code), 2))
        answers = {p: [] for p in pairs}
        for day in DAYS:
            for p, r in zip(pairs, api.get_many([f"station_route/{a}/{b}/least-distance/{day}" for a, b in pairs])):
                if isinstance(r, Exception):
                    raise r
                answers[p].append(r.get("fare"))
        out[code] = table(answers)
        print(f"{code}: {len(out[code])} of {len(pairs)} pairs priced", file=sys.stderr)
    args.out.write_text(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
