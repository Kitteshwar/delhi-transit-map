#!/usr/bin/env python3
"""The real way between the two stations of each change of line that is a walk from one station
to another (DMRC's Dhaula Kuan to Durgabai Deshmukh South Campus over its foot bridge, and Sector
52 to NMRC's Noida Sector 51 over the skywalk), from OpenStreetMap, as data/walks.json.

For each such change (interchanges in data/network.json and data/nmrc.json whose two stations
differ) one Overpass query fetches the footways, steps and corridors around the two stations; of
them, those off the street (a bridge, tunnel, cover, indoor, layer or level tag, steps, corridors
and platforms) make a graph, joined where ways share a node. The walk is the shortest way through
it from a node within NEAR_M of one station's stop to one within NEAR_M of the other's, counting
the straight metres to and from the stops. The page draws it as the walkway between the two.
Run fetch_osm_track.py and fetch_nmrc_timetable.py first. (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import heapq
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from fetch_osm_track import HERE, dist_m, overpass

NEAR_M = 150  # a walk starts and ends this close to a station's stop node
OFF_STREET = ("bridge", "tunnel", "covered", "indoor", "layer", "level", "conveying")


def off_street(tags):
    return (tags.get("highway") in ("steps", "corridor") or tags.get("public_transport") == "platform"
            or any(tags.get(k) not in (None, "no", "0") for k in OFF_STREET))


def shortest(ways, a, b, near=NEAR_M):
    """(metres, [(lat, lon)], way ids) of the shortest way from a to b ((lat, lon)) over ways
    (Overpass ways with nodes and geometry), starting and ending within `near` metres of them and
    counting those straight metres; None when the ways do not join a to b."""
    at, edges = {}, {}
    for w in ways:
        pts = list(zip(w["nodes"], ((g["lat"], g["lon"]) for g in w["geometry"])))
        for (n0, p0), (n1, p1) in zip(pts, pts[1:]):
            at[n0], at[n1] = p0, p1
            d = dist_m(p0, p1)
            edges.setdefault(n0, []).append((n1, d, w["id"]))
            edges.setdefault(n1, []).append((n0, d, w["id"]))
    best, prev, heap = {}, {}, []
    for n, p in at.items():
        d = dist_m(p, a)
        if d <= near:
            best[n] = d
            heap.append((d, n))
    heapq.heapify(heap)
    end, total = None, float("inf")
    while heap:
        d, n = heapq.heappop(heap)
        if d > best[n] or d >= total:
            continue
        left = dist_m(at[n], b)
        if left <= near and d + left < total:
            end, total = n, d + left
        for m, step, wid in edges.get(n, []):
            if d + step < best.get(m, float("inf")):
                best[m], prev[m] = d + step, (n, wid)
                heapq.heappush(heap, (d + step, m))
    if end is None:
        return None
    path, ids, n = [at[end]], [], end
    while n in prev:
        n, wid = prev[n]
        path.append(at[n])
        if wid not in ids:
            ids.append(wid)
    return total, path[::-1], ids[::-1]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--network", type=Path, nargs="+", default=[HERE / "data" / "network.json", HERE / "data" / "nmrc.json"])
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--out", type=Path, default=HERE / "data" / "walks.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "osm")
    ap.add_argument("--max-age-hours", type=float, default=24)
    args = ap.parse_args(argv)
    stops = {}
    for path in sorted(args.track_dir.glob("*.geojson")):
        for f in json.loads(path.read_text())["features"]:
            if f["properties"]["kind"] == "stop":
                stops.setdefault(f["properties"]["code"], tuple(f["geometry"]["coordinates"][::-1]))
    changes = [x for n in args.network for x in json.loads(n.read_text()).get("interchanges", []) if x["from"] != x["to"]]
    walks, warnings = [], []
    for x in changes:
        a, b = stops.get(x["from"]), stops.get(x["to"])
        if not a or not b:
            warnings.append(f"{x['from']}-{x['to']}: a station has no stop on the map")
            continue
        mid, radius = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), round(dist_m(a, b) / 2 + 2 * NEAR_M)
        data = overpass(f'[out:json][timeout:90];way(around:{radius},{mid[0]:.6f},{mid[1]:.6f})'
                        f'["highway"~"^(footway|steps|corridor|pedestrian|path)$"];out geom;', args.cache_dir, args.max_age_hours * 3600)
        found = shortest([w for w in data["elements"] if w["type"] == "way" and off_street(w.get("tags", {}))], a, b)
        if not found:
            warnings.append(f"{x['from']}-{x['to']}: OSM's footways off the street do not join the two stations")
            continue
        metres, path, ids = found
        walks.append({"from": x["from"], "to": x["to"], "lines": x["lines"], "length_m": round(metres),
                      "path": [[round(lon, 6), round(lat, 6)] for lat, lon in path], "osm_ways": ids})
        print(f"{x['from']}-{x['to']}: {metres:.0f} m over {len(ids)} OSM ways (straight {dist_m(a, b):.0f} m)", file=sys.stderr)
    for w in warnings:
        print("warning:", w, file=sys.stderr)
    args.out.write_text(json.dumps({"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                    "attribution": "(c) OpenStreetMap contributors, ODbL", "walks": walks, "warnings": warnings}, indent=1))
    print(f"wrote {args.out}: {len(walks)} of {len(changes)} walks between stations", file=sys.stderr)
    return 1 if warnings else 0


if __name__ == "__main__":
    sys.exit(main())