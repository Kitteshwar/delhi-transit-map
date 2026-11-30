#!/usr/bin/env python3
"""Landmarks for the station search from OpenStreetMap: notable places (those with a wikidata tag)
of a few kinds riders look for, each with the station whose stop is nearest, within RADIUS_M,
written to data/places.json. A place named like any station is left out: the station is already
in the search.

Run fetch_osm_track.py first. Places are (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from fetch_osm_track import BBOX, HERE, dist_m, overpass

RADIUS_M = 1500  # a long walk, but the station riders would use
KINDS = [  # OSM tag filters, each also needing a wikidata tag
    '["tourism"~"^(attraction|museum|zoo|theme_park)$"]', '["historic"~"^(monument|fort|memorial|tomb)$"]',
    '["aeroway"="terminal"]', '["railway"="station"]["station"!~"subway|light_rail|monorail"]["subway"!="yes"]',
    '["amenity"~"^(bus_station|university|hospital|place_of_worship)$"]', '["shop"="mall"]', '["leisure"="stadium"]',
    '["place"~"^(suburb|neighbourhood|quarter)$"]',
]
ALT = ["name:en", "alt_name", "alt_name:en", "short_name", "official_name", "official_name:en"]
norm = lambda s: re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def assign(elements, stops):
    """[{name, alt, at, code, m}] for each named element ({lat, lon} or {center}, tags) within RADIUS_M
    of a stop ({code, name, at: [lon, lat]}), to the nearest; one per name, the nearest, sorted by name."""
    out, stations = {}, {norm(n) for s in stops for n in (s["name"], s.get("osm_name")) if n}
    for e in elements:
        tags, c = e.get("tags", {}), e.get("center", e)
        name = tags.get("name:en") or tags.get("name")
        if not name or "lat" not in c or re.search(r"metro", tags.get("network", ""), re.I):
            continue
        here = (c["lat"], c["lon"])
        d, st = min(((dist_m(here, (s["at"][1], s["at"][0])), s) for s in stops), key=lambda x: x[0], default=(None, None))
        if d is None or d > RADIUS_M or norm(name) in stations:
            continue
        alt = sorted({v for k in ALT for v in re.split(r";", tags.get(k, "")) if v and v != name})
        key = norm(name)
        if key not in out or d < out[key]["m"]:
            out[key] = {"name": name, "alt": alt, "at": [round(c["lon"], 6), round(c["lat"], 6)], "code": st["code"], "m": round(d)}
    return sorted(out.values(), key=lambda p: p["name"])


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--out", type=Path, default=HERE / "data" / "places.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "osm")
    ap.add_argument("--max-age-hours", type=float, default=24, help="reuse a cached Overpass answer younger than this")
    args = ap.parse_args(argv)
    stops = [{"code": f["properties"]["code"], "name": f["properties"]["name"], "osm_name": f["properties"].get("osm_name"),
              "at": f["geometry"]["coordinates"]}
             for path in sorted(args.track_dir.glob("*.geojson"))
             for f in json.loads(path.read_text())["features"] if f["properties"]["kind"] == "stop"]
    query = "".join(f"nwr{k}[\"wikidata\"]({BBOX});" for k in KINDS)
    data = overpass(f"[out:json][timeout:120];({query});out center tags;", args.cache_dir, args.max_age_hours * 3600)
    places = assign(data["elements"], stops)
    args.out.write_text(json.dumps({
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "attribution": "Places (c) OpenStreetMap contributors, ODbL",
        "places": places,
    }, indent=0, ensure_ascii=False))
    print(f"wrote {args.out}: {len(places)} places near {len({p['code'] for p in places})} stations "
          f"from {len(data['elements'])} OSM elements", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
