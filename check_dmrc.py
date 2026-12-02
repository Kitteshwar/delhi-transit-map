#!/usr/bin/env python3
"""Checks the map's data against DMRC now, for the two things that go stale.

1. The network: DMRC's line list and station list against data/network.json. A line that is new,
   gone or has new end stations (a Phase 4 section opening moves a terminus), or a station that is
   new (on a metro line: DMRC lists a depot too) or gone, means re-running extract_dmrc_network.py
   and the steps after it (see README).
2. Drift: at a few stations along each line and direction, the next train DMRC's journey planner
   has leaving there now, against the next one the map has leaving there, which is the stored
   timetable's departure plus the hop times, as web/motion.js runs it. A large gap means DMRC's
   timetable has changed since it was fetched, or the hop times are off along the line.

Exit code 1 when anything changed or a gap is over --tolerance seconds. DMRC publishes no live
running data, so "now" is the planner's timetable for now, not where the trains really are.
"""
import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

from extract_dmrc_network import HERE, IST, Api
from fetch_dmrc_timetable import START, directions, next_train, secs
from headways import hms

PROBES = 5  # stations asked per line and direction, from the first to the last but one


def day_type(date):
    return {5: "saturday", 6: "sunday"}.get(date.weekday(), "weekday")


def network_changes(net, line_list, station_list, on_a_line):
    """What DMRC lists now and data/network.json does not have, or the other way round, as
    sentences. on_a_line(code): whether a station DMRC lists is on a metro line."""
    out = []
    ours = {l["code"]: l for l in net["lines"] if l.get("operator", "DMRC") == "DMRC"}
    theirs = {l["line_code"]: l for l in line_list if l.get("show_in_frontend")}
    for code in sorted(theirs.keys() - ours.keys()):
        out.append(f"new line {code} ({theirs[code]['name']}): {theirs[code]['start_station']} to {theirs[code]['end_station']}")
    for code in sorted(ours.keys() - theirs.keys()):
        out.append(f"line {code} is no longer on DMRC's list")
    for code in sorted(ours.keys() & theirs.keys()):
        now, was = [theirs[code].get("start_station"), theirs[code].get("end_station")], ours[code]["dmrc_termini"]
        if now != was:
            out.append(f"{code} now runs {now[0]} to {now[1]} (was {was[0]} to {was[1]})")
    listed = {s["station_code"]: s["station_name"] for s in station_list}
    dmrc = {c for l in ours.values() for p in l["patterns"] for c in p}
    for code in sorted(listed.keys() - net["stations"].keys()):
        if on_a_line(code):
            out.append(f"new station {code} ({listed[code]})")
    for code in sorted(dmrc - listed.keys()):
        out.append(f"station {code} ({net['stations'][code]['name']}) is no longer on DMRC's list")
    return out


def probes(n):
    """Stop indexes to ask at on a direction of n stops: spread from the first to the last but one."""
    return sorted({round(j * (n - 2) / (PROBES - 1)) for j in range(PROBES)})


def model_next(departures, stops, off, i, t):
    """When the map's next train leaves stop i after t (seconds), as the planner answers: departures, each the time a
    train would leave the first stop; stops, [first stop left, last reached] per train, or None when
    every train runs end to end; off[i], the hop seconds from the first stop to stop i. None if none."""
    return min((d + off[i] for k, d in enumerate(departures)
                if (stops is None or stops[k][0] <= i < stops[k][1]) and d + off[i] > t), default=None)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--network", type=Path, default=HERE / "data" / "network.json")
    ap.add_argument("--schedule", type=Path, default=HERE / "data" / "schedule.json")
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "dmrc")
    ap.add_argument("--at", help="a time of day to check instead of now, HH:MM (IST, today)")
    ap.add_argument("--tolerance", type=int, default=120, help="seconds of drift to accept")
    args = ap.parse_args(argv)
    api = Api(args.cache_dir, 3600)
    net, schedule = json.loads(args.network.read_text()), json.loads(args.schedule.read_text())
    bad = 0

    on_a_line = lambda c: any(isinstance(l, dict) for l in api.get(f"station/{c}").get("metro_lines", []))
    changes = network_changes(net, api.get("line_list"), api.get("station_list"), on_a_line)
    for c in changes:
        print(f"network: {c}")
    if not changes:
        print(f"network: as DMRC lists it now (data of {net['generated_at'][:10]})")
    bad += len(changes)

    now = datetime.now(IST)
    t = secs(args.at + ":00") if args.at else now.hour * 3600 + now.minute * 60 + now.second
    if t < START:
        print("drift: not checked, the planner has no trains before 04:00")
        return 1 if bad else 0
    day, date = day_type(now.date()), now.date().isoformat()
    jobs = [j for j in directions(schedule, {l["code"]: l for l in net["lines"]}, args.track_dir)
            if schedule.get("sources", {}).get(f"{j[0]} {j[1]}", "").startswith("dmrc")]
    asks = [(job, i) for job in jobs for i in probes(len(job[2]))]
    answers = api.get_many([f"station_route/{seq[i]}/{seq[i + 1]}/least-distance/{date}T{hms(t)}.000"
                            for (_, _, seq, _, _), i in asks])
    gaps, rows = [], {}
    for ((key, direction, seq, off, color), i), answer in zip(asks, answers):
        theirs = None if isinstance(answer, Exception) else next_train(answer, color)
        theirs = theirs if theirs is not None and theirs >= t - 60 else None  # not tomorrow's first train
        entry = schedule["lines"][key][day]
        ours = model_next([secs(d) for d in entry[direction]], entry.get(f"{direction}_stops"), off, i, t)
        if theirs is None and ours is None:
            continue  # no more trains from there today, in either
        gap = None if theirs is None or ours is None else theirs - ours
        rows.setdefault((key, direction, seq[0], seq[-1]), []).append((seq[i], gap, theirs, ours))
        if gap is not None:
            gaps.append(abs(gap))
    for (key, direction, a, b), found in rows.items():
        worst = [f"{c} {'no train in ' + ('DMRC' if g is None and th is None else 'the map') if g is None else f'{g:+d} s'}"
                 for c, g, th, _ in found]
        off_by = [g for _, g, _, _ in found if g is None or abs(g) > args.tolerance]
        bad += len(off_by)
        print(f"drift {key:8} {direction:8} {a}->{b}: {', '.join(worst)}" + ("  <- over tolerance" if off_by else ""))
    gaps.sort()
    if gaps:
        print(f"drift: {len(gaps)} stations at {hms(t)} on a {day}, median {gaps[len(gaps) // 2]} s, "
              f"largest {gaps[-1]} s; {bad - len(changes)} over {args.tolerance} s or missing")
    else:
        print(f"drift: no trains at {hms(t)}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())