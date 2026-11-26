#!/usr/bin/env python3
"""Station entrances from OpenStreetMap (railway=subway_entrance nodes) for every station in
data/track/*.geojson, written to data/entrances.json for the map: each entrance goes to the
station whose stop node is nearest, within RADIUS_M, and keeps OSM's gate number (ref) if any.

Run fetch_osm_track.py first. Entrances are (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from fetch_osm_track import BBOX, HERE, dist_m, overpass

RADIUS_M = 250  # deep stations' gates are up to ~200 m from the platforms' middle


def assign(entrances, stops):
    """{code: [{"at": [lon, lat], "ref": ref or None}]}: each entrance ({lat, lon, tags}) to the
    station code of the nearest stop ({code, at: [lon, lat]}) within RADIUS_M, in input order."""
    out = {}
    for e in entrances:
        here = (e["lat"], e["lon"])
        d, code = min(((dist_m(here, (s["at"][1], s["at"][0])), s["code"]) for s in stops), default=(None, None))
        if d is not None and d <= RADIUS_M:
            out.setdefault(code, []).append({"at": [e["lon"], e["lat"]], "ref": e.get("tags", {}).get("ref")})
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--out", type=Path, default=HERE / "data" / "entrances.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "osm")
    ap.add_argument("--max-age-hours", type=float, default=24, help="reuse a cached Overpass answer younger than this")
    args = ap.parse_args(argv)
    stops = [{"code": f["properties"]["code"], "at": f["geometry"]["coordinates"]}
             for path in sorted(args.track_dir.glob("*.geojson"))
             for f in json.loads(path.read_text())["features"] if f["properties"]["kind"] == "stop"]
    data = overpass(f'[out:json][timeout:90];node["railway"="subway_entrance"]({BBOX});out;',
                    args.cache_dir, args.max_age_hours * 3600)
    stations = assign(data["elements"], stops)
    args.out.write_text(json.dumps({
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "attribution": "Entrances (c) OpenStreetMap contributors, ODbL",
        "stations": dict(sorted(stations.items())),
    }, indent=1))
    n = sum(map(len, stations.values()))
    print(f"wrote {args.out}: {n} of {len(data['elements'])} entrances at {len(stations)} of "
          f"{len({s['code'] for s in stops})} stations", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
