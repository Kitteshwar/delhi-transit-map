# Improvements

The task list for the next rounds. `[x]` is done, `[ ]` is open. Batch 1 is done.

## Batch 1: reasons to click

- [x] **Station card.** Clicking a station opens a card: name, lines, the next three trains each
  way from the timetable with minutes to go, DMRC's walking time for each change of line, OSM's
  gate numbers, and opening and closing hours.
- [x] **Follow a train.** Click a train to ride with it: the camera stays behind it and turns with
  the track, and a bar shows its line, where it is going, its next stop and any live correction.
  Dragging the map or Stop ends it.
- [x] **3D buildings.** OSM building outlines extruded to their mapped heights from close in, from
  OpenFreeMap's free vector tiles, so the viaducts stand among the city.

## The timetable

- [x] **DMRC's own timetable.** From DMRC's journey planner, which gives the next train's
  departure for a trip at a time of day, as DMRC's app does: `fetch_dmrc_timetable.py`. Every
  direction of every line; the map's next trains at Kashmere Gate come within 30 s of DMRC's.
- [x] Check whether the planner ever gives different times for Saturday and Sunday (it gave the
  same for a Friday and a Sunday), and fetch each day type if it does. It gives the same on a
  Tuesday, Friday, Saturday and Sunday; one day is used for all three.
- [x] Short trips (trains turning back part way) are run end to end; the planner could tell where
  each starts and ends. Each train now runs from its first stop to its last.
- [x] Use DMRC's line status ("Normal Service") to mark a disrupted line on the legend. As of the
  data fetch: DMRC's API answers only its own site, so the browser cannot ask it live. Fresh
  statuses need the data refreshed (the monthly Action below, or more often).

## Story and first impression

- [x] Opening moment: fly in from the whole network to one station as the clock starts, with one
  sentence over the map.
- [x] Trains running now as the panel's big number, beside the clock.
- [x] "Play the day": 05:00 to 01:00 in about a minute, the camera panning along a line.
- [x] Share a view: time, day, camera and the followed train or station in the URL.

## Trains and animation

- [x] Passengers on platforms, busier in the peaks, boarding when the doors open.
  The peaks are a guessed shape of the day, not DMRC's counts. Shown from zoom 16.5.
- [x] Night: lit car windows and lamps, a dimmed basemap after sunset, by the map's clock.
- [x] Optional sound for a followed train: door chime and the doors-closing announcement.
  Played at 1x and 10x only, after a click (browsers block sound until then).
- [x] Close-up motion: wheels turning, bodies leaning slightly on curves.

## Stations and structures

- [x] Island or side platforms from DMRC's platform list (which platform serves which direction).
  DMRC's list does not say; Wikipedia's infobox does, for 187 stations.
- [x] Real station building outlines where OSM maps them (66 stations), as each one's tap area.
- [x] Real depths and heights where published (Hauz Khas, Chawri Bazar and others) instead of the
  12 m viaduct and 16 m tunnel everywhere. Depths for 9 stations; no heights are published.
- [x] Portal frames or long spans where one line crosses over another, instead of a gap in the
  piers.

## Features for riders

- [ ] Journey planner: fastest trip between two stations from DMRC's hop and walking times, drawn
  on the map and run as a ghost train, with DMRC's fare.
- [ ] Shared live corrections: many riders correcting the same train. Needs hosting and a privacy
  decision first.

## Design

- [x] Panel as a bottom sheet on phones and a side rail on desktop, the search box always there.
- [x] Each line in the legend as a strip map with its running trains as moving dots.
- [x] Keyboard camera control, a reduced-motion setting that pauses the animation, and a
  high-contrast line palette.

## Hosting, speed and upkeep

- [ ] Move the basemap off tile.openstreetmap.org (OpenFreeMap vector tiles), whose policy allows
  blocking heavy apps without notice.
- [ ] Serve MapLibre locally like three.js, so the page does not depend on unpkg.
- [ ] A service worker so the data loads once and the page opens offline.
- [ ] A monthly GitHub Action that re-runs the fetchers and opens a pull request when data changes.
