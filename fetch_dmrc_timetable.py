#!/usr/bin/env python3
"""DMRC's own timetable, from the journey planner behind delhimetrorail.com, written over
data/schedule.json (the estimated one from headways.py) for every line and direction it answers.

Asked for a trip at a time of day, the planner gives the next train's departure from the first
station (`new_start_time`), as DMRC's app does for its next trains. So for each line, pattern and
direction (its stops as data/track/LINE.geojson orders them) this asks for a trip from its first station to the next one at 04:00, then again one
second after each departure it is given, until there are no more trains that day: every departure
from the terminal. Some trains start part way along (Yellow Line trains from Jahangirpuri), so the
same is done at the direction's middle station, and a train there that no terminal departure
accounts for is added, run back to the terminal by the hop times: the map runs every train from
end to end. The planner gave the same times on a Friday and a Sunday, so one day is fetched and
used for all three day types. Run extract_dmrc_network.py and headways.py first.
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

from extract_dmrc_network import HERE, IST, Api
from headways import DAYS, hms

START = 4 * 3600  # before any first train
MAX_TRAINS = 600  # a guard: the busiest line runs about 300 a day from a terminal
SAME_S = 120  # a train at the middle station this close to a terminal one's time there is that one


def secs(text):
    h, m, s = text.split(":")  # seconds can carry a fraction: "06:12:32.500000"
    return int(h) * 3600 + int(m) * 60 + round(float(s))


def next_train(answer, line_color):
    """Seconds after midnight the planner's answer has the next train leave, or None when it
    gives none, or a trip that is not one leg on line_color."""
    legs = answer.get("route") or [] if isinstance(answer, dict) else []
    if len(legs) != 1 or legs[0].get("line") != line_color or not legs[0].get("new_start_time"):
        return None
    return secs(legs[0]["new_start_time"])


def walk(ask, line_color):
    """Every departure in a day: ask(t) is the planner's answer for a trip at t seconds after
    midnight. Stops when there is none, or the answer goes back in time (tomorrow's first train)."""
    out, t = [], START
    while len(out) < MAX_TRAINS and t < 86400:  # the planner takes a time of day
        d = next_train(ask(t), line_color)
        if d is None or d < t - 60:
            break
        out.append(d)
        t = d + 1
    return out


def merge(terminal, middle, offset):
    """Departures from the terminal, with each train at the middle station (about offset seconds on)
    that none of them accounts for added as leaving the terminal that much earlier. DMRC's times
    can run a minute or two off our hop sums, so the offset is first corrected by the median gap."""
    if not terminal:
        return sorted(middle and [m - offset for m in middle])
    near = lambda x: min(terminal, key=lambda d: abs(x - d))
    gaps = sorted(m - offset - near(m - offset) for m in middle)
    offset += gaps[len(gaps) // 2] if gaps else 0
    extra = [m - offset for m in middle if abs(m - offset - near(m - offset)) > SAME_S]
    return sorted(terminal + extra)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--network", type=Path, default=HERE / "data" / "network.json")
    ap.add_argument("--schedule", type=Path, default=HERE / "data" / "schedule.json")
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "dmrc")
    ap.add_argument("--date", default=(datetime.now(IST) + timedelta(days=1)).date().isoformat(), help="day to ask for, YYYY-MM-DD")
    args = ap.parse_args(argv)
    api = Api(args.cache_dir, 30 * 86400)
    lines = {ln["code"]: ln for ln in json.loads(args.network.read_text())["lines"]}
    schedule = json.loads(args.schedule.read_text())

    # The first two stops of each direction as the map runs it (Rapid Metro's reverse skips its loop).
    jobs = []
    for key in schedule["lines"]:
        code, _, pattern = key.partition(":")
        stops = [f["properties"] for f in json.loads((args.track_dir / f"{code}.geojson").read_text())["features"]
                 if f["properties"]["kind"] == "stop" and f["properties"]["pattern"] == int(pattern or 0)]
        for direction in ("forward", "reverse"):
            seq = [s["code"] for s in sorted((s for s in stops if s["direction"] == direction), key=lambda s: s["seq"])]
            hops = next(f["properties"]["hops"] for f in json.loads((args.track_dir / f"{code}.geojson").read_text())["features"]
                        if f["properties"]["kind"] == "track" and f["properties"]["direction"] == direction
                        and f["properties"]["pattern"] == int(pattern or 0))
            i = len(seq) // 2
            jobs.append((key, direction, seq[:2], seq[i:i + 2], sum(h["seconds"] for h in hops[:i]), lines[code]["color_name"]))

    def one(job):
        key, direction, first, mid, offset, color = job
        at = lambda a, b: walk(lambda t: api.get(f"station_route/{a}/{b}/least-distance/{args.date}T{hms(t)}.000"), color)
        try:
            return merge(at(*first), at(*mid), offset) if len(mid) == 2 else at(*first)  # a two-stop branch has no middle
        except RuntimeError as e:  # a failed request: keep the estimate rather than half a day
            print(f"{key} {direction}: {e}", file=sys.stderr)
            return []

    sources = {}
    with ThreadPoolExecutor(max_workers=2) as pool:  # one chain of questions per line and direction
        for (key, direction, (a, b), *_), deps in zip(jobs, pool.map(one, jobs)):
            entry = schedule["lines"][key]
            if deps:
                for day in DAYS:
                    entry[day][direction] = [hms(t) for t in deps]
            sources[f"{key} {direction}"] = "dmrc" if deps else "estimated"
            print(f"{key:8} {direction:8} {a}->{b}: {len(deps)} departures"
                  + (f", {hms(deps[0])} to {hms(deps[-1])}" if deps else ", none: kept the estimate"), file=sys.stderr)
    real = sum(v == "dmrc" for v in sources.values())
    schedule.update(status="dmrc" if real == len(sources) else "mixed" if real else "estimated",
                    generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    source=f"DMRC journey planner, {args.date}", sources=sources)
    args.schedule.write_text(json.dumps(schedule, indent=1))
    print(f"wrote {args.schedule}: {real} of {len(sources)} directions from DMRC", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
