#!/usr/bin/env python3
"""Facts about each station the map draws to typical sizes otherwise, written to data/stations.json:

- whether its platforms are an island between the tracks or one beside each (side), per line where
  the station serves several, and how deep it is underground, from the infobox of its English
  Wikipedia article, found through the article named on its OpenStreetMap station node;
- where OpenStreetMap maps the platforms themselves (railway=platform or public_transport=platform
  ways beside the line's stop), the platform type from where they lie against the two tracks
  (see platform_kind), which wins over Wikipedia's for that line; `platform_source` says which;
- the outline of its station building or area where OpenStreetMap maps one (building=train_station,
  railway=station or public_transport=station ways).

Each OSM node and outline goes to the station whose stop node in data/track/*.geojson is nearest,
within RADIUS_M. Run fetch_osm_track.py first. Platform types and depths come from Wikipedia
(CC BY-SA); outlines are (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from fetch_osm_track import BBOX, HERE, USER_AGENT, dist_m, overpass, point_at, project, xy

RADIUS_M = 300  # an OSM station node can sit a few hundred metres from DMRC's and OSM's stop nodes
OUTLINE_M = 150  # an outline's middle this close to the stop node
WIKI = "https://en.wikipedia.org/w/api.php"
ALONG_M = 120  # platform points this far either side of the stop count (DMRC platforms: 70-180 m)
BESIDE_M = 25  # and this far to either side of the forward track
CLEAR_M = 0.8  # a platform's middle this far inside the tracks is between them
OUTSIDE_M = 6  # and a side platform's middle at most this far outside its track (DMRC's: 3-5 m)
STEP_M = 5


def field(wikitext, *names):
    """The value of the first infobox field present among names, or ''."""
    for name in names:
        m = re.search(r"\n[ \t]*\|[ \t]*" + name + r"[ \t]*=[ \t]*([^\n]*)", wikitext)
        if m and m.group(1).strip() and not m.group(1).strip().startswith("|"):
            return m.group(1)
    return ""


def platforms(text, lines):
    """{line code or '*': 'island' | 'side'} from an infobox platform field. lines: {code: words that
    name the line in a qualifier, e.g. ('yellow',)}. A type with a qualifier like "(Yellow Line)"
    goes to that line; without one, to every line ('*'), unless the field names both types."""
    out, bare = {}, set()
    for kind, qual in re.findall(r"\[\[(Island|Side)[ _]platforms?(?:\|[^\]]*)?\]\][^\[(<|]*(?:\(([^)]*)\))?", text, re.I):
        kind = kind.lower()
        codes = [c for c, words in lines.items() if qual and any(w in qual.lower() for w in words)]
        if codes:
            out.update({c: kind for c in codes})
        else:
            bare.add(kind)
    if len(bare) == 1 and not out:
        out["*"] = bare.pop()
    return out


def depth_m(text):
    """Metres underground from an infobox depth field ("{{cvt|29|m}}", "29 m"), or None."""
    m = re.search(r"(\d+(?:\.\d+)?)\s*(?:\|\s*)?m\b", text)
    v = m and float(m.group(1))
    return v if v and 5 <= v <= 60 else None


def platform_kind(track, s, at_s, other, platforms):
    """'island', 'side' or None (OSM's platforms do not say) for a station on a track (points
    [(lat, lon)], distances s) with its stop at at_s: other is the other direction's track there
    ((lat, lon) nearest the stop), platforms each a list of (lat, lon). Each platform is sampled
    every STEP_M over its part within ALONG_M of the stop and BESIDE_M of the track, and measured
    to the left of the track: wholly between the two tracks it is an island; with a platform's
    middle just outside each track (within OUTSIDE_M), side platforms. Any platform farther out
    (OSM's schematic ones in some tunnels, or another line's at a four-track station) or one over
    both tracks, and the station says nothing. Where the two
    tracks are drawn as one line, platforms just either side of it are side platforms."""
    o = point_at(track, s, at_s)
    a, b = point_at(track, s, max(at_s - 10, 0)), point_at(track, s, min(at_s + 10, s[-1]))
    (ax, ay), (bx, by) = xy(a, o), xy(b, o)
    n = math.hypot(bx - ax, by - ay) or 1
    ux, uy = (bx - ax) / n, (by - ay) / n
    def left(p):
        x, y = xy(p, o)
        return x * ux + y * uy, ux * y - uy * x
    r = left(other)[1]
    found = []  # (middle, least, most) metres to the left, per platform
    for pts in platforms:
        uv = [left(p) for p in pts]
        near = []
        for (u0, v0), (u1, v1) in zip(uv, uv[1:]):
            k = max(1, int(math.hypot(u1 - u0, v1 - v0) / STEP_M))
            near += [(u0 + (u1 - u0) * i / k, v0 + (v1 - v0) * i / k) for i in range(k + 1)]
        near = [v for u, v in near if abs(u) <= ALONG_M and abs(v) <= BESIDE_M]
        if len(near) >= 3:
            found.append((sum(near) / len(near), min(near), max(near)))
    if abs(r) < 2 * CLEAR_M + 1:  # one line for both tracks
        half = OUTSIDE_M + abs(r) / 2
        mids = [m for m, _, _ in found if 1.5 < abs(m) <= half]
        return "side" if mids and min(mids) < 0 < max(mids) else None
    lo, hi = sorted((0.0, r))
    if any(m < lo - OUTSIDE_M or m > hi + OUTSIDE_M for m, _, _ in found):
        return None  # a platform that fits neither track: schematic, or another line's at a four-track station
    if any(lo + CLEAR_M < m < hi - CLEAR_M and least >= lo - 1 and most <= hi + 1 for m, least, most in found):
        return "island"
    if any(hi + CLEAR_M <= m for m, _, _ in found) and any(m <= lo - CLEAR_M for m, _, _ in found):
        return "side"  # one beside each track: with one only, the other track's may be an island's far side
    return None


def osm_platforms(track_dir, ways):
    """{(station code, line key): kind} from platform_kind for every stop where OSM maps a platform
    within BESIDE_M. ways: Overpass platform ways. The line key is the line code, an extension's
    being its line's (as Wikipedia's are keyed)."""
    plats = [[(g["lat"], g["lon"]) for g in w["geometry"]] for w in ways
             if w.get("geometry") and not ({"bus", "highway", "amenity"} & {k for k, v in w["tags"].items() if v in ("yes", "bus_stop", "bus_station")})]
    out = {}
    for path in sorted(track_dir.glob("*.geojson")):
        fs = [f for f in json.loads(path.read_text())["features"]]
        tracks = {(p["pattern"], p["direction"]): ([(c[1], c[0]) for c in f["geometry"]["coordinates"]], p["s"])
                  for f in fs for p in [f["properties"]] if p["kind"] == "track"}
        for f in fs:
            st = f["properties"]
            if st["kind"] != "stop" or st["direction"] != "forward" or (st["pattern"], "reverse") not in tracks:
                continue
            track, s = tracks[(st["pattern"], "forward")]
            here = point_at(track, s, st["s"])
            near = [p for p in plats if dist_m(here, p[len(p) // 2]) < 300 and min(dist_m(here, q) for q in p) < ALONG_M]
            back, bs = tracks[(st["pattern"], "reverse")]
            kind = near and platform_kind(track, s, st["s"], point_at(back, bs, project(back, bs, here)[0]), near)
            if kind:
                out[(st["code"], st["line"].replace("EXTN", ""))] = kind
    return out


def nearest(at, stops, within):
    """The code of the stop ({code, at: [lon, lat]}) nearest at ((lat, lon)), within metres, or None."""
    d, code = min(((dist_m(at, (s["at"][1], s["at"][0])), s["code"]) for s in stops), default=(None, None))
    return code if d is not None and d <= within else None


def wikitexts(titles, cache_dir):
    """{title: wikitext} for English Wikipedia articles, 50 to a request, following redirects."""
    out, titles = {}, sorted(titles)
    cache = cache_dir / "wikipedia.json"
    known = json.loads(cache.read_text()) if cache.exists() else {}
    todo = [t for t in titles if t not in known]
    for i in range(0, len(todo), 50):
        q = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                                    "format": "json", "formatversion": 2, "redirects": 1, "titles": "|".join(todo[i:i + 50])})
        with urllib.request.urlopen(urllib.request.Request(f"{WIKI}?{q}", headers={"User-Agent": USER_AGENT}), timeout=60) as r:
            d = json.loads(r.read())["query"]
        back = {x["to"]: x["from"] for x in d.get("redirects", []) + d.get("normalized", [])}
        for page in d["pages"]:
            text = page.get("revisions", [{}])[0].get("slots", {}).get("main", {}).get("content", "")
            title = page["title"]
            while title in back:
                title = back[title]
            known[title] = text
        time.sleep(1)
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(known))
    return {t: known.get(t, "") for t in titles}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--network", type=Path, default=HERE / "data" / "network.json")
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--out", type=Path, default=HERE / "data" / "stations.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "osm")
    ap.add_argument("--max-age-hours", type=float, default=24, help="reuse a cached Overpass answer younger than this")
    args = ap.parse_args(argv)
    stops = [{"code": f["properties"]["code"], "at": f["geometry"]["coordinates"]}
             for path in sorted(args.track_dir.glob("*.geojson"))
             for f in json.loads(path.read_text())["features"] if f["properties"]["kind"] == "stop"]
    lines = {}
    for ln in json.loads(args.network.read_text())["lines"]:
        word = ln["color_name"].split()[0].lower()
        lines[ln["code"]] = {"LN10": ("airport", "orange"), "LN11": ("rapid",)}.get(ln["code"], (word,))
    lines = {c: w for c, w in lines.items() if "EXTN" not in c}  # an extension's stations are its line's

    data = overpass(f'[out:json][timeout:120];node["railway"="station"]["wikipedia"~"^en:"]({BBOX});out tags center;'
                    f'(way["building"="train_station"]({BBOX});way["railway"="station"]({BBOX});'
                    f'way["public_transport"="station"]({BBOX}););out tags geom;',
                    args.cache_dir, args.max_age_hours * 3600)
    articles, outlines = {}, []
    for e in data["elements"]:
        if e["type"] == "node":
            code = nearest((e["lat"], e["lon"]), stops, RADIUS_M)
            if code:
                articles.setdefault(code, set()).add(e["tags"]["wikipedia"][3:])
        elif len(e.get("geometry", [])) >= 4 and e["geometry"][0] == e["geometry"][-1]:
            ring = [[g["lon"], g["lat"]] for g in e["geometry"]]
            mid = (sum(p[1] for p in ring[:-1]) / (len(ring) - 1), sum(p[0] for p in ring[:-1]) / (len(ring) - 1))
            code = nearest(mid, stops, OUTLINE_M)
            if code:
                height = re.match(r"\d+(\.\d+)?", e["tags"].get("height", ""))
                outlines.append({"code": code, "ring": ring, "height": float(height.group()) if height else None})

    ways = overpass(f'[out:json][timeout:120];(way["railway"="platform"]({BBOX});way["public_transport"="platform"]({BBOX}););out tags geom;',
                    args.cache_dir, args.max_age_hours * 3600)["elements"]
    texts = wikitexts({t for ts in articles.values() for t in ts}, args.cache_dir)
    stations = {}
    for code, titles in sorted(articles.items()):
        for title in sorted(titles):
            text = texts.get(title, "")
            plat, depth = platforms(field(text, "platform", "platforms"), lines), depth_m(field(text, "depth"))
            if plat or depth:
                st = stations.setdefault(code, {"articles": []})
                st["articles"].append(title)
                st.setdefault("platforms", {}).update(plat)
                if depth:
                    st["depth_m"] = max(st.get("depth_m", 0), depth)
    differ = []
    for (code, line), kind in sorted(osm_platforms(args.track_dir, ways).items()):
        st = stations.setdefault(code, {"articles": []})
        wiki = st.get("platforms", {}).get(line, st.get("platforms", {}).get("*"))
        if wiki and wiki != kind:
            differ.append(f"{code} {line}: OSM {kind}, Wikipedia {wiki}")
        st.setdefault("platforms", {})[line] = kind
        st.setdefault("platform_source", {})[line] = "osm"
    for d in differ:
        print("OSM and Wikipedia differ:", d, file=sys.stderr)
    args.out.write_text(json.dumps({
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "attribution": "Platform types and depths from English Wikipedia (CC BY-SA); platform types where platform_source says osm, and outlines, (c) OpenStreetMap contributors, ODbL",
        "stations": stations, "outlines": outlines}, indent=1))
    kinds = [k for st in stations.values() for k in st.get("platforms", {}).values()]
    print(f"wrote {args.out}: {len(articles)} stations with an article, {len(stations)} with facts "
          f"({kinds.count('island')} island, {kinds.count('side')} side, "
          f"{sum('depth_m' in s for s in stations.values())} depths; "
          f"{sum(len(s.get('platform_source', {})) for s in stations.values())} platform types from OSM); {len(outlines)} outlines at "
          f"{len({o['code'] for o in outlines})} stations", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
