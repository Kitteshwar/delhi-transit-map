#!/usr/bin/env python3
"""Noida Metro's Aqua Line, from NMRC's own Train Timings page, as data/nmrc.json: its stations,
hop times, fares, change to the Blue Line and timetable, in the shapes data/network.json and
data/schedule.json use, which the page adds to DMRC's.

NMRC's page gives, for each of the 21 stations and both directions, the first train on Monday to
Saturday and on Sunday, the last train to the second, and a fare table by stations travelled.
Its text gives the headway: 6 min 35 s at the peak and 10 min off peak, Monday to Friday. So:

- A hop's time is the gap between the last train's times at its two stations, the mean of the
  two directions where both are given (at each end only one is). Like DMRC's, it includes a dwell.
- Trains leave each end from the first train to the last at those headways. The page does not
  say when the peak is, nor the weekend headway, so these come from NMRC as the press quoted it:
  the peak is 08:00-11:00 and 17:00-20:00, Monday to Friday (Hindustan Times, 5 Feb 2021, NMRC's
  deputy general manager Sandhya Sharma), and Saturdays and Sundays run every 15 minutes (Indian
  Express, 1 Jun 2019, NMRC's executive director P D Upadhyay; Hindustan Times, 5 Feb 2021). The
  6 min 35 s peak replaced 7 min 30 s on 1 Nov 2026 (Hindustan Times, 1 Nov 2026).
- A station whose first train comes before any from the end could reach it starts a train of its
  own: on NMRC's page, Noida Sector 142 towards the Depot and Sector 144 towards Sector 51.
- Station positions are OSM's stop nodes on the Aqua Line routes, paired in order (NMRC's page
  gives none). Hindi names are Wikidata's labels for the line's stations (NMRC gives none; OSM has
  name:hi on 2 of 21), matched by English name. All 21 stations are elevated (Wikipedia, Aqua Line).
- The change at Noida Sector 51 to DMRC's Sector 52 (Blue Line) is the 400 m air-conditioned
  skywalk with travelators opened on 28 Aug 2026 (Times of India, 28 Aug 2026), which takes "just
  five minutes" (Curly Tales, 22 Sep 2026). fetch_osm_walks.py draws its path from OSM.

Then run fetch_osm_track.py --network data/nmrc.json --line AQUA for the track.
"""
import argparse
import html
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from fetch_osm_track import BBOX, HERE, USER_AGENT, overpass, same_name
from headways import departures, hms

URL = "https://www.nmrcnoida.com/Passenger-Information/Metro-Rail/Train-Timings"
CODE = "AQUA"
PEAK_S, OFF_PEAK_S = 395, 600  # NMRC's page: "6 minutes 35 second during the peak hours and 10 minutes during off peak"
WEEKEND_S = 900  # "On Saturdays and Sundays, the frequency is ... 15 minutes" (NMRC, Indian Express 1 Jun 2019)
BANDS = {"weekday": [["00:00", OFF_PEAK_S], ["08:00", PEAK_S], ["11:00", OFF_PEAK_S], ["17:00", PEAK_S], ["20:00", OFF_PEAK_S]],
         "saturday": [["00:00", WEEKEND_S]], "sunday": [["00:00", WEEKEND_S]]}  # peak 8-11 and 5-8 (NMRC, Hindustan Times 5 Feb 2021)
STARTS_S = 120  # a first train this much earlier than one from the end could be there starts there
CHANGE_BLUE = "SFTN"  # DMRC's Sector 52 Noida, over the foot bridge from Noida Sector 51
CHANGE_MIN = 5  # the skywalk "helps travellers cover the distance in just five minutes" (Curly Tales, 22 Sep 2026)
DAYS_COLUMNS = {"weekday": 0, "saturday": 0, "sunday": 2}  # first-train columns: Monday to Saturday, Sunday


def clock(text):
    """Seconds after midnight from "6:00" or "23:26:55"; None for "-"."""
    parts = text.strip().split(":")
    if len(parts) < 2 or not all(p.isdigit() for p in parts):
        return None
    h, m, s = (list(map(int, parts)) + [0])[:3]
    return h * 3600 + m * 60 + s


def parse(page):
    """NMRC's two tables: stations [(name, [first Mon-Sat towards Depot, towards Sector 51, first
    Sunday both ways, last both ways], seconds or None)] in order from Sector 51, and the fare
    slabs [[up to stations, Monday to Saturday, Sunday]]."""
    body = re.sub(r"<!--.*?-->", "", page, flags=re.S)
    cell = lambda c: html.unescape(re.sub(r"<[^>]+>", "", c)).strip()
    rows = lambda t: [[cell(c) for c in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r, re.S)]
                      for r in re.findall(r"<tr[^>]*>(.*?)</tr>", re.search(r"<tbody>(.*?)</tbody>", t, re.S).group(1), re.S)]
    tables = re.findall(r"<table.*?</table>", body, re.S)
    timing = next(t for t in tables if "First Train" in t)
    fares = next(t for t in tables if "Stations Travelled" in t)
    stations = [(r[0], [clock(c) for c in r[1:]]) for r in rows(timing) if len(r) == 7]
    slabs = []
    for label, weekday, sunday in (r for r in rows(fares) if len(r) == 3):
        n = re.findall(r"\d+", label)
        slabs.append([math.inf if "above" in label.lower() else int(n[-1]), int(weekday), int(sunday)])
    if len(stations) < 2 or not slabs:
        raise ValueError("NMRC's page has no timing or fare table where expected")
    return stations, slabs


def in_order(times):
    """Times along a run that may pass midnight (23:57:49, 00:02:07): each after the one before."""
    out, prev = [], None
    for t in times:
        if t is not None:
            t += 86400 if prev is not None and prev > t + 43200 else 0
            prev = t
        out.append(t)
    return out


def hop_seconds(last_down, last_up):
    """Per hop from Sector 51 on, the mean of the last train's gaps in the two directions where both
    are given. last_down: times towards the Depot in station order; last_up: towards Sector 51."""
    down, up = in_order(last_down), in_order(last_up[::-1])[::-1]
    out = []
    for i in range(len(down) - 1):
        gaps = [b - a for a, b in ((down[i], down[i + 1]), (up[i + 1], up[i])) if a is not None and b is not None]
        if not gaps or min(gaps) <= 0:
            raise ValueError(f"no last-train times for hop {i}")
        out.append(round(sum(gaps) / len(gaps)))
    return out


def starts(first, off):
    """Trains that start part way: [(stop index, its first departure there)], from the first train's
    time at each stop (in travel order, None where none is given) and hop seconds off[i] to it."""
    trains, out = [(first[0], 0)], []
    for i, f in enumerate(first):
        reach = min((t + off[i] - off[s] for t, s in trains if s <= i), default=math.inf)
        if f is not None and i and f < reach - STARTS_S:
            trains.append((f, i)); out.append((i, f))
    return out


def timetable(rows, off):
    """schedule.json's entry for the line: departures from the first stop per day and direction,
    with [first stop, last stop] per train where some start part way."""
    n, entry = len(rows), {"run_seconds": off[-1]}
    cols = list(zip(*(times for _, times in rows)))
    for day, c in DAYS_COLUMNS.items():
        entry[day] = {}
        for direction, k, flip in (("forward", 0, False), ("reverse", 1, True)):
            first = list(cols[c + k])[::-1] if flip else list(cols[c + k])
            last = list(cols[4 + k])[::-1] if flip else list(cols[4 + k])
            o = [off[-1] - x for x in off[::-1]] if flip else off
            profile = {"first_departure": {direction: hms(first[0])[:5]}, "last_departure": {direction: hms(last[0])[:5]},
                       "headways": {day: BANDS[day]}}
            trains = [(t, 0) for t in departures(profile, direction, day)]
            trains += [(f - o[i], i) for i, f in starts(first, o)]
            trains.sort()
            entry[day][direction] = [hms(t) for t, _ in trains]
            if any(s for _, s in trains):
                entry[day][f"{direction}_stops"] = [[s, n - 1] for _, s in trains]
    return entry


WIKIDATA_LINE = "Q41668068"  # Aqua Line (Noida Metro)
# Wikidata's English labels where they are not NMRC's names.
WIKIDATA_ALIASES = {"rainbow": "noida sector 50", "depot": "depot station"}


def station_key(name):
    """An English station name reduced for matching: "Noida Sector 51 metro station" and "Noida Sector
    51" alike, Wikidata's other labels mapped to NMRC's by WIKIDATA_ALIASES."""
    k = " ".join(re.sub(r"\bmetro station\b|[^a-z0-9 ]", " ", name.lower()).split())
    return WIKIDATA_ALIASES.get(k, k)


def hindi_label(label):
    """A Wikidata Hindi label without its "metro station" and any bracketed note, with 0-9 for the
    Devanagari digits some labels use (DMRC's Hindi names have "सेक्टर-52")."""
    label = re.sub(r"\s*\([^)]*\)", "", label).translate({0x966 + d: str(d) for d in range(10)})
    return re.sub(r"\s*(स्टेशन\s*)?मेट्रो स्टेशन$", "", label).strip()


def hindi_names(cache_dir, max_age_s):
    """{station_key: Hindi name} from Wikidata's labels for the Aqua Line's stations ({} if it fails)."""
    cached = cache_dir / "wikidata-aqua.json"
    if not (cached.exists() and time.time() - cached.stat().st_mtime < max_age_s):
        q = ('SELECT ?en ?hi WHERE { ?s wdt:P81 wd:%s . ?s rdfs:label ?en FILTER(lang(?en)="en") '
             '?s rdfs:label ?hi FILTER(lang(?hi)="hi") }' % WIKIDATA_LINE)
        req = urllib.request.Request("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q}),
                                     headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                rows = json.loads(r.read())["results"]["bindings"]
        except (OSError, ValueError, KeyError) as e:
            print(f"warning: no Hindi names from Wikidata: {e}", file=sys.stderr)
            return {}
        cache_dir.mkdir(parents=True, exist_ok=True)
        cached.write_text(json.dumps(rows, ensure_ascii=False))
    return {station_key(b["en"]["value"]): hindi_label(b["hi"]["value"]) for b in json.loads(cached.read_text())}


def fetch(cache_dir, max_age_s):
    cached = cache_dir / "train-timings.html"
    if cached.exists() and time.time() - cached.stat().st_mtime < max_age_s:
        return cached.read_text()
    req = urllib.request.Request(URL, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp:
        page = resp.read().decode("utf-8")
    cache_dir.mkdir(parents=True, exist_ok=True)
    cached.write_text(page)
    return page


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=HERE / "data" / "nmrc.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache")
    ap.add_argument("--max-age-hours", type=float, default=24)
    args = ap.parse_args(argv)
    age = args.max_age_hours * 3600
    rows, slabs = parse(fetch(args.cache_dir / "nmrc", age))
    data = overpass(f'[out:json][timeout:90];rel["type"="route"]["route"="subway"]["network"="Noida Metro"]["ref"="Aqua Line"]'
                    f'({BBOX})->.r;.r out body;node(r.r:"stop");out;', args.cache_dir / "osm", age)
    nodes = {e["id"]: e for e in data["elements"] if e["type"] == "node"}
    route = next(e for e in data["elements"] if e["type"] == "relation" and "Sector 51" in e["tags"].get("from", ""))
    stops = [nodes[m["ref"]] for m in route["members"] if m["type"] == "node" and m["role"] == "stop"]
    if len(stops) != len(rows):
        sys.exit(f"OSM's route {route['id']} has {len(stops)} stops, NMRC's page {len(rows)} stations")
    warnings = [f"{name}: OSM calls it '{s['tags'].get('name')}'" for (name, _), s in zip(rows, stops)
                if not same_name(name, s["tags"].get("name"))]
    codes = [f"AQ{i + 1:02d}" for i in range(len(rows))]
    hops = hop_seconds([t[4] for _, t in rows], [t[5] for _, t in rows])
    off = [sum(hops[:i]) for i in range(len(rows))]
    hi = hindi_names(args.cache_dir / "nmrc", age)
    stations = {c: {"name": name, "lat": round(s["lat"], 6), "lon": round(s["lon"], 6), "type": "Elevated",
                    "interchange": c == codes[0], "opening_time": None, "closing_time": None, "lines": [CODE],
                    **({"name_hi": hi[station_key(name)]} if station_key(name) in hi else {})}
                for c, (name, _), s in zip(codes, rows, stops)}
    warnings += [f"{name}: no Hindi name on Wikidata" for name, _ in rows if station_key(name) not in hi]
    out = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": f"NMRC, {URL}; station positions OpenStreetMap (route {route['id']})",
        "hop_seconds_include_one_dwell": True,
        "stations": stations,
        "lines": [{"code": CODE, "operator": "NMRC", "name": "Aqua Line", "color_name": "Aqua Line", "color_name_hi": "एक्वा लाइन",
                   "color": "#00ffff",  # OSM's colour=aqua for the routes
                   "patterns": [codes], "loop": False,
                   "hops": [{"from": a, "to": b, "seconds": h} for a, b, h in zip(codes, codes[1:], hops)],
                   "fare_by_stations": [[None if up == math.inf else up, w, s] for up, w, s in slabs]}],
        "interchanges": [{"from": CHANGE_BLUE, "to": codes[0], "lines": ["LN3", CODE],
                          "minutes": CHANGE_MIN, "via": []}],
        "schedule": {"lines": {CODE: timetable(rows, off)}, "sources": {f"{CODE} forward": "nmrc", f"{CODE} reverse": "nmrc"}},
        "warnings": warnings,
    }
    args.out.write_text(json.dumps(out, indent=1))
    for w in warnings:
        print("warning:", w, file=sys.stderr)
    day = out["schedule"]["lines"][CODE]["weekday"]
    print(f"wrote {args.out}: {len(codes)} stations, {off[-1] / 60:.0f} min end to end, weekday "
          f"{len(day['forward'])} trains towards the Depot and {len(day['reverse'])} towards Sector 51", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())