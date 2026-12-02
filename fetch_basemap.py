#!/usr/bin/env python3
"""The basemap's layers, from OpenFreeMap's Positron (light) and Dark styles, as web/basemap.json, so
the map draws its own vector basemap from OpenFreeMap's tiles instead of tile.openstreetmap.org's
raster tiles (whose usage policy lets OSM block heavy apps without notice). Each style's layers on
its OpenMapTiles source are kept, their source renamed to the page's `ofm`; the Natural Earth
relief layers (low zooms only) are left out. Re-run when OpenFreeMap changes its styles.
"""
import argparse
import json
import sys
import urllib.request
from pathlib import Path

from fetch_osm_track import HERE, USER_AGENT

STYLES = {"light": "https://tiles.openfreemap.org/styles/positron", "dark": "https://tiles.openfreemap.org/styles/dark"}
SOURCE = "openmaptiles"


def layers(style):
    """A style's layers drawn from its OpenMapTiles source, or a background, with that source as `ofm`."""
    out = []
    for layer in style["layers"]:
        if layer["type"] == "background" or layer.get("source") == SOURCE:
            out.append({**layer, **({"source": "ofm"} if "source" in layer else {}), "id": f"base-{layer['id']}"})
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=HERE / "web" / "basemap.json")
    args = ap.parse_args(argv)
    styles = {}
    for name, url in STYLES.items():
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
            styles[name] = json.loads(r.read())
    sprites = {s["sprite"] for s in styles.values()}
    if len(sprites) != 1:
        sys.exit(f"the styles use different sprites: {sorted(sprites)}")
    out = {"sprite": sprites.pop(), "attribution": "OpenFreeMap's Positron and Dark styles, after OpenMapTiles' Positron and Dark Matter; data (c) OpenStreetMap contributors",
           **{name: layers(s) for name, s in styles.items()}}
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out}: {len(out['light'])} light and {len(out['dark'])} dark layers", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())