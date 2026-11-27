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

- [ ] **DMRC's own timetable.** Delhi's Open Transit Data portal (otd.delhi.gov.in, run by the
  Delhi Government and IIIT-Delhi) publishes DMRC's static GTFS: 262 stops, 36 routes, 17,997
  trips, 411,686 stop times, last updated 10 Aug 2023. Downloading it means accepting its terms
  (usage type, purpose) and its terms restrict modifying or reusing the contents, so it needs the
  owner's decision. Plan once downloaded: derive each line's real headways by hour and its first
  and last trains, feed them to `headways.py`, and keep estimates only for lines opened since.
- [ ] Pin first and last trains to DMRC's published ones where the GTFS has none.
- [ ] Use DMRC's line status ("Normal Service") to mark a disrupted line on the legend.

## Story and first impression

- [ ] Opening moment: fly in from the whole network to one station as the clock starts, with one
  sentence over the map.
- [ ] Trains running now as the panel's big number, beside the clock.
- [ ] "Play the day": 05:00 to 01:00 in about a minute, the camera panning along a line.
- [ ] Share a view: time, day, camera and the followed train or station in the URL.

## Trains and animation

- [ ] Passengers on platforms, busier in the peaks, boarding when the doors open.
- [ ] Night: lit car windows and lamps, a dimmed basemap after sunset, by the map's clock.
- [ ] Optional sound for a followed train: door chime and the doors-closing announcement.
- [ ] Close-up motion: wheels turning, bodies leaning slightly on curves.

## Stations and structures

- [ ] Island or side platforms from DMRC's platform list (which platform serves which direction).
- [ ] Real station building outlines where OSM maps them (66 stations).
- [ ] Real depths and heights where published (Hauz Khas, Chawri Bazar and others) instead of the
  12 m viaduct and 16 m tunnel everywhere.
- [ ] Portal frames or long spans where one line crosses over another, instead of a gap in the
  piers.

## Features for riders

- [ ] Journey planner: fastest trip between two stations from DMRC's hop and walking times, drawn
  on the map and run as a ghost train, with DMRC's fare.
- [ ] Shared live corrections: many riders correcting the same train. Needs hosting and a privacy
  decision first.

## Design

- [ ] Panel as a bottom sheet on phones and a side rail on desktop, the search box always there.
- [ ] Each line in the legend as a strip map with its running trains as moving dots.
- [ ] Keyboard camera control, a reduced-motion setting that pauses the animation, and a
  high-contrast line palette.

## Hosting, speed and upkeep

- [ ] Move the basemap off tile.openstreetmap.org (OpenFreeMap vector tiles), whose policy allows
  blocking heavy apps without notice.
- [ ] Serve MapLibre locally like three.js, so the page does not depend on unpkg.
- [ ] A service worker so the data loads once and the page opens offline.
- [ ] A monthly GitHub Action that re-runs the fetchers and opens a pull request when data changes.
