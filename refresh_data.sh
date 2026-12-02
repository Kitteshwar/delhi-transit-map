#!/usr/bin/env bash
# Re-runs every fetcher in order (see README, "Run it locally"), carrying on past one that fails so
# that the rest still refresh. Prints what failed and exits 1 if anything did. Used monthly by
# .github/workflows/refresh-data.yml; run it here the same way.
set -u
cd "$(dirname "$0")"
failed=()
step() { echo "== $*"; "$@" || failed+=("$*"); }
lines=$(python3 -c "import json; print(' '.join('--line ' + l['code'] for l in json.load(open('data/network.json'))['lines']))")
step python3 extract_dmrc_network.py
# shellcheck disable=SC2086
step python3 fetch_osm_track.py $lines
step python3 fetch_nmrc_timetable.py
step python3 fetch_osm_track.py --network data/nmrc.json --line AQUA
step python3 fetch_osm_entrances.py
step python3 fetch_osm_turnbacks.py
step python3 fetch_dmrc_fares.py
step python3 fetch_osm_places.py
step python3 fetch_station_facts.py
step python3 fetch_osm_walks.py
step python3 fetch_basemap.py
step python3 headways.py
step python3 fetch_dmrc_timetable.py
step python3 -m unittest discover -s tests
step node --test tests/*.mjs
if ((${#failed[@]})); then
  printf 'failed: %s\n' "${failed[@]}"
  exit 1
fi
