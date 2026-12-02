# Contributing

Thanks for helping. This is a hobby project: a 3D map of every Delhi Metro and Noida Metro train,
run by the timetable. Corrections to the data are as welcome as code.

## Run it

```
python3 -m http.server 8765 --bind 127.0.0.1   # then open http://127.0.0.1:8765/web/
```

No build step and no packages: the page is plain ES modules in `web/`, with MapLibre GL JS and
three.js in `web/vendor/`. The data scripts use Python 3's standard library only.

## Before a pull request

- `python3 -m unittest discover -s tests` and `node --test tests/*.mjs` pass.
- `node tests/visual/run.mjs` passes with the server running (it needs `playwright-core`:
  `npm install --no-save playwright-core` and `npx playwright-core install chromium-headless-shell`).
  If your change is meant to change the picture, run it with `--update` and say so in the pull
  request, with the new shots.
- `node tests/perf/run.mjs` stays within `tests/perf/budget.json`. If a change has to cost more,
  update it with `--update` and say why.
- New logic has a test. Pure functions live in the `web/*.js` modules and the Python scripts, so
  they can be tested without a browser; the page wires them up.
- Comments say why, not what. Write the README and comments in plain sentences.

## The data

Each file in `data/` comes from one script, listed in the README under "Where the data comes from",
with its source and the date it was fetched. To refresh everything, run `./refresh_data.sh`. A
value that comes from a news report or a press release names it next to the value (see
`config/consists.json` and `fetch_nmrc_timetable.py`). Please do the same: no guessed values
without saying they are a guess and why.

Track, stations and the basemap are (c) OpenStreetMap contributors under the ODbL; mapping a
missing platform, tail track or foot bridge in OpenStreetMap improves this map on the next refresh.

## Code

The code is GPL-3.0 (see `LICENSE`); by sending a pull request you agree to license your change
the same way.
