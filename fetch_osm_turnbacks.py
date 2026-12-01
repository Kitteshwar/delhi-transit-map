#!/usr/bin/env python3
"""How trains turn back at each end of each line, on OpenStreetMap's real track there: the tail
tracks past the platforms, the crossovers between them and any loop. For every end of every line
in data/track/*.geojson (rings excepted), finds on OSM's subway, light-rail and monorail ways the
shortest way from where the arriving train's front stops to where the departing train's front
stands: round a loop if OSM maps one ("loop"), else out past a joint, a stop to change ends a
train's length clear of it, and back through it onto the other track ("reverse"). Writes
data/turnbacks.json; the page draws a standard loop at an end with neither (OSM maps no tail
tracks or crossovers at most ends, and at a few the crossover is before the station).

Run fetch_osm_track.py first. Track (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import heapq
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

from fetch_osm_track import BBOX, HERE, dist_m, overpass, xy

TURN_DEG = 35    # sharpest change of direction at a joint a train can take (crossovers are ~10 degrees)
SNAP_M = 6.0     # a route point lies within this of its OSM way (some routes are drawn a little off it)
SEARCH_M = 2500  # longest way out from the platform considered


def graph(ways):
    """{node: (lat, lon)} and {node: set(neighbours)} from Overpass ways with nodes and geometry."""
    at, adj = {}, {}
    for w in ways:
        ids, geo = w["nodes"], w["geometry"]
        for n, g in zip(ids, geo):
            at[n] = (g["lat"], g["lon"])
        for u, v in zip(ids, ids[1:]):
            if u != v:
                adj.setdefault(u, set()).add(v)
                adj.setdefault(v, set()).add(u)
    return at, adj


def heading(a, b, origin):
    (x1, y1), (x2, y2) = xy(a, origin), xy(b, origin)
    return math.atan2(y2 - y1, x2 - x1)


def smooth_turn(at, p, c, n):
    """Whether a train going p -> c can carry on to n."""
    d = (heading(at[c], at[n], at[c]) - heading(at[p], at[c], at[c]) + math.pi) % (2 * math.pi) - math.pi
    return abs(d) <= math.radians(TURN_DEG)


def run(adj, node, at=None, within=math.inf):
    """The edges (frozensets) of the stretch of track through `node` between joints and ends, as far
    as `within` metres of it (at: node positions, needed with within)."""
    out, todo = set(), [node]
    while todo:
        c = todo.pop()
        for n in adj[c]:
            e = frozenset((c, n))
            if e not in out:
                out.add(e)
                if len(adj[n]) == 2 and (within == math.inf or dist_m(at[node], at[n]) < within):
                    todo.append(n)
    return out


def snap(at, adj, point, toward, name, avoid=frozenset()):
    """Put node `name` on the way edge nearest point (lat, lon), within SNAP_M and not in `avoid`,
    splitting it. Returns (behind, ahead): its neighbours behind and ahead when going toward `toward`
    (lat, lon), or None."""
    best = None
    for u, ns in adj.items():
        for v in ns:
            if not (isinstance(u, int) and isinstance(v, int)) or u > v or frozenset((u, v)) in avoid:
                continue
            (ux, uy), (vx, vy) = xy(at[u], point), xy(at[v], point)
            L2 = (vx - ux) ** 2 + (vy - uy) ** 2
            f = min(max(-(ux * (vx - ux) + uy * (vy - uy)) / L2, 0), 1) if L2 else 0
            d = math.hypot(ux + f * (vx - ux), uy + f * (vy - uy))
            if d <= SNAP_M and (best is None or d < best[0]):
                best = (d, u, v, f)
    if best is None:
        return None
    _, u, v, f = best
    at[name] = (at[u][0] + f * (at[v][0] - at[u][0]), at[u][1] + f * (at[v][1] - at[u][1]))
    adj[u].discard(v); adj[v].discard(u)
    adj[name] = {u, v}; adj[u].add(name); adj[v].add(name)
    tx, ty = xy(toward, at[name])
    vx, vy = xy(at[v], at[name])
    return (u, v) if vx * tx + vy * ty > 0 else (v, u)


def plan_turn(at, adj, start, goal, clear):
    """The way from `start` to `goal`, each a (behind, node) pair: a train at node going away from
    behind. {"kind": "loop", "legs": [nodes]} when it can run straight round; else {"kind":
    "reverse", "legs": [out, back], "skip": metres}: out past a joint J to a point R `clear` metres
    beyond it (R as a (lat, lon), the last of `out`), back to J (the first `skip` metres of back
    retrace out) and on. Each leg's nodes start with the one behind. None when there is no way
    within SEARCH_M."""
    L = lambda u, v: dist_m(at[u], at[v])
    # Forward from start: states (p, c), a train at c having come from p.
    s0 = start
    dist, par, heap = {s0: 0.0}, {s0: None}, [(0.0, s0)]
    while heap:
        d, (p, c) = heapq.heappop(heap)
        if d > dist[(p, c)] or d > SEARCH_M:
            continue
        for n in adj.get(c, ()):
            if n != p and smooth_turn(at, p, c, n) and d + L(c, n) < dist.get((c, n), math.inf):
                dist[(c, n)] = d + L(c, n); par[(c, n)] = (p, c)
                heapq.heappush(heap, (dist[(c, n)], (c, n)))
    nodes = lambda st, parents: (nodes(parents[st], parents) if parents[st] else [st[0]]) + [st[1]]
    if goal in dist:
        return {"kind": "loop", "legs": [nodes(goal, par)]}
    # Back from goal: how far each state is from reaching it.
    rest, nxt, heap = {goal: 0.0}, {goal: None}, [(0.0, goal)]
    while heap:
        d, (p, c) = heapq.heappop(heap)
        if d > rest[(p, c)] or d > SEARCH_M:
            continue
        for q in adj.get(p, ()):
            if q != c and smooth_turn(at, q, p, c) and d + L(p, c) < rest.get((q, p), math.inf):
                rest[(q, p)] = d + L(p, c); nxt[(q, p)] = (p, c)
                heapq.heappush(heap, (rest[(q, p)], (q, p)))

    def run_on(p, c, metres):
        """From c (come from p), straight on for `metres`: the nodes and the end point, or None."""
        path, left = [c], metres
        while True:
            ahead = [n for n in adj.get(c, ()) if n != p and smooth_turn(at, p, c, n)]
            if not ahead:
                return None
            n = min(ahead, key=lambda n: abs(heading(at[c], at[n], at[c]) - heading(at[p], at[c], at[c])))
            if L(c, n) >= left:
                f = left / L(c, n)
                return path, (at[c][0] + f * (at[n][0] - at[c][0]), at[c][1] + f * (at[n][1] - at[c][1]))
            left -= L(c, n); path.append(n); p, c = c, n
    best = None
    for (p, j), d in dist.items():
        for f in adj.get(j, ()):
            if f == p or not smooth_turn(at, p, j, f):
                continue
            for n in adj.get(j, ()):
                if n in (f, p) or (j, n) not in rest or not smooth_turn(at, f, j, n):
                    continue
                total = d + 2 * clear + L(j, n) + rest[(j, n)]
                if best is None or total < best[0]:
                    best = (total, (p, j), f, n)
    if best is None:
        return None
    _, st, f, n = best
    tail = run_on(st[1], f, clear - L(st[1], f)) if L(st[1], f) < clear else ([], None)
    if tail is None:  # no room past the joint for the whole train
        return None
    j = st[1]
    if L(j, f) >= clear:
        g = clear / L(j, f)
        out_tail, R = [], (at[j][0] + g * (at[f][0] - at[j][0]), at[j][1] + g * (at[f][1] - at[j][1]))
    else:
        out_tail, R = [f] + tail[0][1:], tail[1]
    out = [at[x] for x in nodes(st, par) + out_tail] + [R]
    back_nodes, s = [], (j, n)
    while s:
        back_nodes.append(s[1]); s = nxt[s]
    back = [R] + [at[x] for x in reversed(out_tail)] + [at[j]] + [at[x] for x in back_nodes]
    return {"kind": "reverse", "legs": [out, back], "skip": clear}


def train_m(cars):
    return cars * 22 + (cars - 1) * 1


def ends(track_dir, consists):
    """Each end to turn at: the arriving track and its front at its last stop, the departing track and
    its front at its first stop, and the train's length."""
    for path in sorted(track_dir.glob("*.geojson")):
        fs = json.loads(path.read_text())["features"]
        tracks = [f for f in fs if f["properties"]["kind"] == "track"]
        for a in tracks:
            pa = a["properties"]
            others = [b for b in tracks if b["properties"].get("pattern") == pa.get("pattern") and b["properties"]["direction"] != pa["direction"]]
            stops = lambda t: sorted((f["properties"] for f in fs if f["properties"]["kind"] == "stop" and f["properties"].get("pattern") == t["properties"].get("pattern")
                                      and f["properties"]["direction"] == t["properties"]["direction"]), key=lambda st: st["seq"])
            if not others:
                continue
            b, sa, length = others[0], stops(a), train_m(consists[pa["line"]])
            sb = stops(b)
            if sa[0]["code"] == sa[-1]["code"] or sa[-1]["code"] != sb[0]["code"]:
                continue  # a ring, or not the same end
            front = lambda st, t: min(st["platform"]["s_end"] if st.get("platform") else st["s"] + length / 2, t["properties"]["length_m"])
            yield {"line": pa["line"], "pattern": pa.get("pattern"), "arrive": pa["direction"], "station": sa[-1]["code"],
                   "a": a, "a_front": front(sa[-1], a), "b": b, "b_front": front(sb[0], b), "train": length}


def point_at(t, d):
    c, s = t["geometry"]["coordinates"], t["properties"]["s"]
    i = max(k for k in range(len(s) - 1) if s[k] <= d) if d > 0 else 0
    f = (d - s[i]) / (s[i + 1] - s[i]) if s[i + 1] > s[i] else 0
    return (c[i][1] + f * (c[i + 1][1] - c[i][1]), c[i][0] + f * (c[i + 1][0] - c[i][0]))


def turn_at(ways, end):
    """The turn for one end (see ends) on OSM's ways near it, as written to the file, or None: legs
    from where the arriving train's front stops (A) to where the departing train's front stands (B)."""
    at, adj = graph(ways)
    a, b, L = end["a"], end["b"], end["train"]
    pa, pb = point_at(a, end["a_front"]), point_at(b, end["b_front"])
    back = point_at(a, end["a_front"] - 10)
    rb = snap(at, adj, pb, point_at(b, end["b_front"] + 10), "B")
    # The arriving front on its own track: not the departing one's, which the route can lie nearer.
    ra = rb and snap(at, adj, pa, (2 * pa[0] - back[0], 2 * pa[1] - back[1]), "A", avoid=run(adj, "B", at, 2 * L + 100))
    if not ra or not rb:
        return None
    t = plan_turn(at, adj, (ra[0], "A"), (rb[0], "B"), L + 15)
    if not t:
        return None
    legs = [[at[x] if not isinstance(x, tuple) else x for x in leg][1:] for leg in t["legs"]]  # from A, not the node behind
    if t["kind"] == "reverse":
        legs[1] = legs[1][1:] if legs[1][0] == legs[0][-1] else legs[1]
        legs[1] = [legs[0][-1]] + legs[1]
    lonlat = lambda leg: [[round(p[1], 7), round(p[0], 7)] for p in leg]
    out = {k: end[k] for k in ("line", "pattern", "arrive", "station")}
    out.update(kind=t["kind"], legs=[lonlat(leg) for leg in legs])
    if t["kind"] == "reverse":
        out["skip"] = t["skip"]
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--track-dir", type=Path, default=HERE / "data" / "track")
    ap.add_argument("--consists", type=Path, default=HERE / "config" / "consists.json")
    ap.add_argument("--out", type=Path, default=HERE / "data" / "turnbacks.json")
    ap.add_argument("--cache-dir", type=Path, default=HERE / ".cache" / "osm")
    ap.add_argument("--max-age-hours", type=float, default=24 * 7, help="reuse a cached Overpass answer younger than this")
    args = ap.parse_args(argv)
    consists = json.loads(args.consists.read_text())["lines"]
    data = overpass(f'[out:json][timeout:180];way["railway"~"^(subway|light_rail|monorail)$"]({BBOX});out geom;',
                    args.cache_dir, args.max_age_hours * 3600)
    found, missed = [], []
    for end in ends(args.track_dir, consists):
        here = point_at(end["a"], end["a_front"])
        near = [w for w in data["elements"] if any(dist_m(here, (g["lat"], g["lon"])) < SEARCH_M for g in w["geometry"])]
        t = turn_at(near, end)
        (found if t else missed).append(t or f"{end['line']}:{end['pattern']} {end['station']}")
    args.out.write_text(json.dumps({
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "attribution": "Track (c) OpenStreetMap contributors, ODbL",
        "ends": found,
    }, indent=1))
    kinds = {k: sum(t["kind"] == k for t in found) for k in ("loop", "reverse")}
    print(f"wrote {args.out}: {len(found)} ends on OSM's track ({kinds['loop']} loops, {kinds['reverse']} reversing "
          f"past a crossover); none found at {len(missed)}: {', '.join(missed) or '-'}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
