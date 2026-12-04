#!/usr/bin/env python3
"""DMRC's own timetable, from the journey planner behind delhimetrorail.com, written over
data/schedule.json (the estimated one from headways.py) for every line and direction it answers.

Asked for a trip at a time of day, the planner gives the next train's departure from the first
station (`new_start_time`), as DMRC's app does for its next trains. So for each line, pattern and
direction (its stops as data/track/LINE.geojson orders them) this asks for a trip from its first station to the next one at 04:00, then again one
second after each departure it is given, until there are no more trains that day: every departure
from the terminal. The same is done at the middle station and the last but one, and trains are
followed from one to the next (see trips): a train starting or ending part way along (Yellow Line
trains from Vishwavidyalaya) is found there, and where exactly is asked of the planner too. A
trip from A to B at a train's own departure from A comes back with that train only if it goes on
to B, else with a later one; and a trip from an earlier station C to B arrives at B with the same
train only if that train calls at C. A loop or ring is run end to end, from its terminal and middle.

Each day type is asked for on its own date: a weekday, the Saturday and the Sunday after it. On 2
Dec 2026 most lines ran the same times every day, but Magenta and Grey start an hour later on
Sundays and run less often, and Rapid Metro's headways differ on both weekend days. So for each
direction a Saturday or Sunday is first probed (the first trains, and the next at 10:00 and 18:00)
and only fetched in full where the probe differs from the weekday's; else the weekday's trains are
used. Run extract_dmrc_network.py and headways.py first.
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
    day, _, text = text.rpartition("T")  # past midnight the planner writes "1900-01-01T00:04:10"
    h, m, s = text.split(":")  # seconds can carry a fraction: "06:12:32.500000"
    return (86400 if day else 0) + int(h) * 3600 + int(m) * 60 + round(float(s))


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


def trips(n, off, departures, leg):
    """Where each train of one direction starts and ends: [(t, s, e)], t the time it would leave
    the first stop on the hop times (it leaves its own first probe station at DMRC's time), s the
    first stop it leaves and e the last it reaches, by stop index (0 to n - 1). off[i] is the hop
    seconds from the first stop to stop i; departures(j) every departure from stop j in the day;
    leg(a, b, t) the planner's one leg for a trip from stop a to stop b at t, or None."""
    probes = sorted({0, n // 2, n - 2})
    gets = lambda a, b, t, k: (lambda l: l and l.get(k) and secs(l[k]))(leg(a, b, t))
    reaches = lambda a, t, b: (lambda d: d is not None and abs(d - t) <= 2)(gets(a, b, t - 1, "new_start_time"))
    chains = [{"first": 0, "start": 0, "at": {0: d}} for d in departures(0)]
    for P, Q in zip(probes, probes[1:]):
        alive, there, taken = [c for c in chains if "end" not in c], departures(Q), set()
        near = lambda x: min(there, key=lambda d: abs(x - d)) if there else None
        o = off[Q] - off[P]
        gaps = sorted(near(c["at"][P] + o) - c["at"][P] - o for c in alive) if there else []
        o += gaps[len(gaps) // 2] if gaps else 0  # DMRC's times run a little off the hop sums
        lost = []
        for c in alive:
            q = near(c["at"][P] + o)
            if q is not None and q not in taken and abs(q - c["at"][P] - o) <= SAME_S:
                taken.add(q); c["at"][Q] = q
            else:
                lost.append(c)
        for c in lost:  # not where expected: on to Q after all (found by its arrival), or ending before
            t = c["at"][P]
            arrive = reaches(P, t, Q) and gets(P, Q, t - 1, "new_end_time")
            q = next((d for d in there if d not in taken and arrive <= d <= arrive + SAME_S), None) if arrive else None
            if q is not None:
                taken.add(q); c["at"][Q] = q; continue
            if arrive:  # it gets to Q and goes no further
                c["end"] = Q; continue
            lo, hi = P + 1, Q  # it reaches lo, not hi
            while hi - lo > 1:
                k = (lo + hi) // 2
                lo, hi = (k, hi) if reaches(P, t, k) else (lo, k)
            c["end"] = lo
        for q in there:  # a train that started after P: the first stop at which it is the same train
            if q in taken:
                continue
            target = gets(Q, Q + 1, q - 1, "new_end_time")
            est = lambda k: round(q - (off[Q] - off[k]) * o / max(off[Q] - off[P], 1))
            serves = lambda k: target is not None and gets(k, Q + 1, est(k) - 60, "new_end_time") == target
            lo, hi = P, Q  # it does not call at lo, it calls at hi
            while hi - lo > 1:
                k = (lo + hi) // 2
                lo, hi = (lo, k) if serves(k) else (k, hi)
            chains.append({"first": Q, "start": hi, "at": {Q: q}})
    out = []
    for c in chains:
        out.append((c["at"][c["first"]] - off[c["first"]], c["start"], c.get("end", n - 1)))
    return sorted(out)


PROBES_AT = ((START, 2), (10 * 3600, 3), (18 * 3600, 3))  # (from, how many trains): a day's shape


def probe(ask, color):
    """The departures a day's probe sees, from ask(t) as walk takes it: the first trains, and the next
    ones from 10:00 and 18:00. Two days with the same probe are taken to run the same timetable."""
    out = []
    for t, n in PROBES_AT:
        for _ in range(n):
            d = next_train(ask(t), color)
            if d is None or d < t - 60:
                break
            out.append(d)
            t = d + 1
    return out


def day_dates(weekday):
    """{day type: YYYY-MM-DD}: the weekday given, and the Saturday and Sunday after it."""
    w = datetime.fromisoformat(weekday).date()
    if w.weekday() > 4:
        raise ValueError(f"{weekday} is not a weekday")
    sat = w + timedelta(days=5 - w.weekday())
    return {"weekday": w.isoformat(), "saturday": sat.isoformat(), "sunday": (sat + timedelta(days=1)).isoformat()}


def next_weekday(today):
    d = today + timedelta(days=1)
    while d.weekday() > 4:
        d += timedelta(days=1)
    return d.isoformat()


def directions(schedule, lines, track_dir):
    """Each schedule key and direction as the map runs it (Rapid Metro's reverse skips its loop):
    (key, direction, stop codes in order, hop seconds from the first stop to each, line colour)."""
    jobs = []
    for key in schedule["lines"]:
        code, _, pattern = key.partition(":")
        features = [f["properties"] for f in json.loads((track_dir / f"{code}.geojson").read_text())["features"]
                    if f["properties"]["pattern"] == int(pattern or 0)]
        for direction in ("forward", "reverse"):
            seq = [s["code"] for s in sorted((s for s in features if s["kind"] == "stop" and s["direction"] == direction), key=lambda s: s["seq"])]
            hops = next(f["hops"] for f in features if f["kind"] == "track" and f["direction"] == direction)
            jobs.append((key, direction, seq, [sum(h["seconds"] for h in hops[:i]) for i in range(len(seq))], lines[code]["color_name"]))
    return jobs


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--network", type=Path, default=HERE / "data" / "network.json")
    ap.add_argument("--schedule", type=Path, default=HERE / "data" / "schedule.json")
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "dmrc")
    ap.add_argument("--date", default=next_weekday(datetime.now(IST).date()),
                    help="the weekday to ask for, YYYY-MM-DD; the Saturday and Sunday after it are asked for too")
    args = ap.parse_args(argv)
    api = Api(args.cache_dir, 30 * 86400)
    lines = {ln["code"]: ln for ln in json.loads(args.network.read_text())["lines"]}
    schedule = json.loads(args.schedule.read_text())

    jobs = directions(schedule, lines, args.track_dir)
    dates = day_dates(args.date)

    def one(job, date):
        key, direction, seq, off, color = job
        ask = lambda a, b, t: api.get(f"station_route/{seq[a]}/{seq[b]}/least-distance/{date}T{hms(t)}.000")
        def leg(a, b, t):
            try:
                r = ask(a, b, max(t, 0))
            except RuntimeError:  # the planner fails now and then on one time (HTTP 500): a second later
                r = ask(a, b, max(t, 0) + 1)
            legs = (r.get("route") if isinstance(r, dict) else None) or []
            return legs[0] if len(legs) == 1 and legs[0].get("line") == color else None
        day = lambda j: walk(lambda t: ask(j, j + 1, t), color)
        n, i = len(seq), len(seq) // 2
        try:
            if len(set(seq)) < n or n < 4:  # a loop, ring or short branch: end to end, as before
                return [(t, 0, n - 1) for t in (merge(day(0), day(i), off[i]) if n > 2 else day(0))]
            return trips(n, off, day, leg)
        except (RuntimeError, ValueError) as e:  # a failed request or an odd answer: keep the estimate
            print(f"{key} {direction}: {e}", file=sys.stderr)
            return []

    # The weekday's, then each weekend day's where its probe differs from the weekday's.
    def days(job):
        key, direction, seq, _, color = job
        sig = lambda date: probe(lambda t: api.get(f"station_route/{seq[0]}/{seq[1]}/least-distance/{date}T{hms(t)}.000"), color)
        out = {"weekday": one(job, dates["weekday"])}
        try:
            base = sig(dates["weekday"])
            for day in ("saturday", "sunday"):
                out[day] = one(job, dates[day]) if sig(dates[day]) != base else out["weekday"]
        except RuntimeError as e:  # the probe failed: the weekday's for the weekend too
            print(f"{key} {direction} weekend probe: {e}", file=sys.stderr)
        return out

    sources = {}
    with ThreadPoolExecutor(max_workers=2) as pool:  # one chain of questions per line and direction
        for (key, direction, seq, *_), by_day in zip(jobs, pool.map(days, jobs)):
            entry, n = schedule["lines"][key], len(seq)
            for day in DAYS:
                found = by_day.get(day, by_day["weekday"])
                short = [(s, e) for _, s, e in found if (s, e) != (0, n - 1)]
                entry[day].pop(f"{direction}_stops", None)
                if found:
                    entry[day][direction] = [hms(t) for t, _, _ in found]
                    if short:  # first stop left and last reached per train, where any runs short
                        entry[day][f"{direction}_stops"] = [[s, e] for _, s, e in found]
                if day != "weekday" and found is by_day["weekday"]:
                    continue
                ends = {}
                for s, e in short:
                    ends[f"{seq[s]}-{seq[e]}"] = ends.get(f"{seq[s]}-{seq[e]}", 0) + 1
                print(f"{key:8} {direction:8} {day:8} {seq[0]}->{seq[-1]}: {len(found)} trains"
                      + (f", {hms(found[0][0])} to {hms(found[-1][0])}" if found else ", none: kept the estimate")
                      + (f"; short trips {ends}" if ends else ""), file=sys.stderr)
            sources[f"{key} {direction}"] = "dmrc" if by_day["weekday"] else "estimated"
            own = [d for d in ("saturday", "sunday") if d in by_day and by_day[d] is not by_day["weekday"]]
            if own:
                sources[f"{key} {direction}"] += f" (own {', '.join(own)})"
    real = sum(v.startswith("dmrc") for v in sources.values())
    schedule.update(status="dmrc" if real == len(sources) else "mixed" if real else "estimated",
                    generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    source=f"DMRC journey planner, {dates['weekday']} (weekday), {dates['saturday']} and {dates['sunday']}",
                    dates=dates, sources=sources)
    args.schedule.write_text(json.dumps(schedule, separators=(',', ':')))  # compact: 258 KB, not 653 KB indented
    print(f"wrote {args.schedule}: {real} of {len(sources)} directions from DMRC", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
