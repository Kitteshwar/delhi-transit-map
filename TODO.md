# Improvements

The task list for the next rounds. `[x]` is done, `[ ]` is open. Batch 1 is done. Round 2 starts
at "Interaction".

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

- [x] Journey planner: fastest trip between two stations from DMRC's hop and walking times, drawn
  on the map and run as a ghost train, with DMRC's fare. "Plan a trip" (`web/plan.js`), by the
  timetable the map runs, in a card of its own that folds down on a phone.
- [ ] Shared live corrections: many riders correcting the same train. Needs hosting and a privacy
  decision first.

## Design

- [x] Panel as a bottom sheet on phones and a side rail on desktop, the search box always there.
- [x] Each line in the legend as a strip map with its running trains as moving dots.
- [x] Keyboard camera control, a reduced-motion setting that pauses the animation, and a
  high-contrast line palette.

## Hosting, speed and upkeep

- [x] Move the basemap off tile.openstreetmap.org (OpenFreeMap vector tiles), whose policy allows
  blocking heavy apps without notice. OpenFreeMap's Positron and Dark styles (`fetch_basemap.py`).
- [x] Serve MapLibre locally like three.js, so the page does not depend on unpkg.
- [x] A service worker so the data loads once and the page opens offline (`web/sw.js`: the page's
  own files network first, OpenFreeMap's versioned tiles cache first).
- [x] A monthly GitHub Action that re-runs the fetchers and opens a pull request when data changes
  (`.github/workflows/refresh-data.yml`, `refresh_data.sh`). Not yet run on GitHub.

## Interaction

- [x] Swipe the phone sheet open and closed by its grip, with a half-height stop that shows the strip
  legend without covering the map.
- [x] Tap a line in the legend to dim the others and fit the camera to it; tap again to restore.
- [x] A histogram of trains running under the clock, so the peaks show before you drag to them.
- [x] Reset view and compass buttons, to recover from a tilted, turned map.
- [x] Station card: next three departures each way with a ticking countdown, first and last train,
  and "Take me there", which follows the next train leaving. Each departure time is the button: it
  follows that train, greyed until the train is on the line.
- [x] Search by line and by landmark (Connaught Place, airport T3); remember recent searches.
  Landmarks are OSM's notable places near stations (`fetch_osm_places.py`); T3 is "Terminal 3".
- [x] Click a train's dot in the strip legend to follow it.
- [x] Long-press on the map drops a pin and names the nearest station with the walking distance.
  The distance is a straight line with an estimated walk; real walking routes need a router.

## Trains and animation, round 2

- [x] Weather from a live source: Open-Meteo (free, no key, allows browser requests, so it works from
  GitHub Pages; OpenWeatherMap needs a key a static site cannot keep secret). Rain, fog and haze
  drawn on the map, subtle and off under reduce motion. Sunrise and sunset from its daily data in
  place of the sun-angle formula in `nightAt`, which stays as the offline fallback. Its grid is about
  10 km, so a handful of points across the network (Dwarka, Rajiv Chowk, Noida, Gurugram) blended
  between, not one per station. Hourly values follow the map's clock; its 16-day forecast and
  archive cover other dates, and past the forecast the weather freezes at the last known value.
  Done for today's date only: the map's clock has a time and a timetable day, not a date, so the
  forecast's later days and the archive are not used. Past the hours fetched it holds the last one.
- [x] Headlight beams in tunnels and a glow on the tunnel walls as a train passes.
- [x] Train interior through the windows up close: seats, standing passengers at peak, the lit route
  strip.
- [x] Terminal turnback: a train arriving at a terminus pauses, swaps its lights end for end and
  leaves the other way, instead of vanishing while a new one appears. It waits on its arrival
  track and moves across to the departure track as it leaves (no crossovers on the map); not on
  the Pink Line ring, which runs round.
- [x] Turning back past the line ends onto the other track instead of moving across: on OSM's own
  tail tracks and crossovers at 9 ends, a standard 60 m loop at 16 where OSM maps no track past
  the platforms joined to the other one, none at Rapid Metro's Cyber City end (its tracks end
  693 m apart). Part-way turnbacks still move across.
- [ ] Map the missing tail tracks and crossovers in OSM (or find them under other tags), so the
  16 standard loops can give way to the real track. Other tags searched on 2 Dec 2026: railway=rail
  sidings, yards, crossovers and spurs, construction, disused, narrow gauge and tram ways (1,422 in
  all) add no end to the 10 found. What is left is mapping them in OpenStreetMap, a person's work.
- [x] Pantograph sparks, and a horn before a tunnel for a followed train.
- [x] Driver's view: a camera in the cab of the followed train, looking forward. Underground it
  rides at street level, as MapLibre's camera cannot go below ground.

## Design, round 2

- [x] A typeface chosen for the page: one Devanagari-plus-Latin family (Mukta, Hind or Baloo 2) set
  well, instead of the system font with Hindi in a fallback face. Hind, served from web/fonts,
  was already in place.
- [x] A dark theme as a setting, separate from the night dimming: dark panel, dark basemap.
- [x] Line swatches as DMRC's signage roundels (the line's letter in its colour) in the legend,
  search results and the card. The mark is the line's number (A for the Airport Express, R for
  Rapid Metro), as letters clash (Green and Grey, Red and Rapid).
- [x] An opening reveal: the network drawn line by line, then the trains fading in, in place of the
  flight.
- [x] Save a picture: the current view rendered with a caption (time, day, trains running).

## Features for riders, round 2

- [x] Fare between two stations from DMRC's fare table (the planner API returns it). Worked out
  instead, as DMRC does: distance slabs over the shortest way, a slab cheaper on Sundays; 661 of
  677 planner answers match, the rest are one slab out at a slab's edge. The Airport Express and
  Rapid Metro by DMRC's tables, each part of a trip paid apart.
- [x] For the followed train, the platform and which door side opens at each stop, from the
  island/side data in `stations.json`.
- [x] Lift and escalator availability where DMRC publishes it, on the station card. As of the
  last network fetch, not live.
- [x] Last train tonight from the station you are at, with a warning when you would miss the
  connection at an interchange.
- [x] The women's coach marked on the platform (front of the train, by direction), for GPS mode.
  Not on Rapid Metro, which has no women's coach (its cars lost their pink panels too).

## Data and accuracy

- [x] Noida's Aqua Line (NMRC): a second fetcher for its timetable (`fetch_nmrc_timetable.py`).
- [x] OSM-mapped platforms and foot bridges where they exist, in place of the generated ones:
  island or side from OSM's platforms at 20 stations (`fetch_station_facts.py`), and the two walks
  between stations along OSM's foot bridge and skywalk (`fetch_osm_walks.py`). Drawing OSM's
  platform outlines themselves is left: OSM has them at about 30 stations.
- [x] Phase 4 extensions (Majlis Park to Maujpur, Janakpuri West to RK Ashram, Aerocity to
  Tughlakabad) as sections open; keep `network.json` current. `check_dmrc.py` says when DMRC's
  lists change; on 2 Dec 2026 `network.json` matched them.
- [x] A drift check: the model's predicted arrivals at a station against DMRC's next-train times
  fetched now (`check_dmrc.py`).

## Engineering and upkeep, round 2

- [x] Visual regression: the Playwright screenshot script run in CI on a few fixed views, failing
  on a pixel diff (`tests/visual/run.mjs`, `.github/workflows/test.yml`). The reference shots were
  taken on the dev box; GitHub's runner may draw a little differently, so the first run there may
  need `--update`.
- [x] Performance budget: frames per second on a low-end phone profile. Culling trains out of view
  and instancing the car meshes were already done (`train3d.js`). As a software GPU's frame rate says
  nothing about a phone's, the budget is draw calls, triangles and script time per frame instead
  (`tests/perf/run.mjs`, run in CI); a real phone would still confirm the frame rate.
- [x] Draw the stations' 3D only from close in: their merged meshes (the whole network, one per
  material) were drawn at every zoom, where they are under a pixel. Now from zoom 12, with the
  viaduct deck, track bed and tunnel: the whole network in view went from 867,000 triangles a frame
  to 63,000, the picture the same but for a few pixels.
- [x] A Lighthouse pass for accessibility and performance; fix what it flags. Run as axe-core (the
  accessibility checks Lighthouse uses) and a load timing, as Lighthouse itself is not installable
  here: axe flagged content outside landmarks, fixed (the panel is `main`, the map and the follow
  bar are regions); MapLibre's script was render-blocking, now `defer`.
- [x] Split `index.html`'s module into `panel.js`, `camera.js` and `story.js`: `panel.js` (the
  sheet), `load.js` (loading and assembling the data), `camera.js` (the view from above and from
  the cab) and `story.js` (the opening). Following a train stays in the page: it holds the frame
  loop's state (the train followed, the card, the clock).
- [x] `CONTRIBUTING.md`, and a data-provenance section in the README: which source feeds which
  feature, with fetch dates (the README's "Where the data comes from" table).

## Round 3: fix first

- [x] The page waits for the basemap: the trains are shown only after MapLibre's `load` event, which
  never came in a test where OpenFreeMap's tiles failed, so the page stayed on "Loading the
  timetable". Show the trains once the data is in, whatever the basemap does, and serve the
  station-name font (Noto Sans glyphs, a few hundred KB) from `web/` so names show too. Now on
  MapLibre's `style.load`, and the Noto Sans glyphs the page uses (Regular, Bold, Italic: Latin,
  Latin extended, Devanagari, punctuation; 1.1 MB, each range fetched only when drawn) are in
  `web/fonts/glyphs/`. Checked with every OpenFreeMap request blocked: trains and names show.
- [x] Sunday timetable: `fetch_dmrc_timetable.py` found the planner giving the same times every day,
  but DMRC's press release says Pink, Magenta and Grey start at 7 AM on Sundays. Fetch a Sunday and
  compare; fetch weekends apart if they differ. Each day type now has its own date (3, 5 and 6 Dec
  2026): Magenta, its extension and Grey start at 07:00 on Sundays with fewer trains (Grey 79
  against 113), Rapid Metro differs on both weekend days; Pink is the same every day.
- [x] Re-fetch the timetable: `check_dmrc.py` found Rapid Metro every 6 minutes against the 7 min
  20 s fetched for 28 Nov. Fetched again for 3 Dec 2026: Rapid Metro 136 trains a weekday (was 126);
  the drift check at 18:30, median 27 s (was 40 s).
- [x] A simpler overhead-line mast: the masts are 430,000 of the 1.9 million triangles a frame in
  close views. 18 triangles a mast instead of 36 (no faces nobody sees, no steady arm): Rajiv
  Chowk close in, 1.89 to 1.67 million.

## Round 3: data and accuracy

- [x] More from DMRC's station API on the station card: parking (lots, car, bike and cycle spaces,
  nearest gate), facilities (ATMs, toilets and others, with the gate or platform near them), nearby
  places with distances, the description and the station's phone numbers. Rajiv Chowk has 7
  parking lots and 8 facility kinds. `extract_dmrc_network.py` writes `data/station_details.json`
  (370 KB, fetched after the map is up): gates (step-free, closed), parking, toilets, water, ATMs,
  medical help, ticket machines, food and police, nearby places with walking minutes, and the
  station's phones. The description is left out: long, and English only.
- [x] Hindi: DMRC's API serves station names in Hindi (`/api/v2/hi/`: राजीव चौक). Both names on
  the map, in search and on the cards, and a language switch for the page. Done: every DMRC station's
  Hindi name (`name_hi`) and line colour name (`color_name_hi`) in `network.json`, on the station
  card, in the search results, and searchable ("राजीव", "ब्लू लाइन").
- [x] Hindi on the map: MapLibre 6.20.0 (from 4.7.1), whose `font-faces` draws each station's
  Hindi name under its English one in Hind 600, served from web/fonts.
- [ ] Hindi, still to do: a Hindi version of the page's own text, for a language switch. Was: on the map, where MapLibre 4.7.1 lays out Devanagari without joining its
  letters and vowel signs (no complex text shaping), so labels would read wrong. MapLibre 6.7 added
  `font-faces` and 6.9 complex-script shaping (6.20.0 is current); the upgrade crosses two major
  versions (ESM only from 6.0, new custom-layer matrices from 5.0, WebGL2 only). Or, on 4.7.1, draw
  each Hindi name to a canvas (the browser shapes it) and show it as an icon. And a Hindi version
  of the page's own text, for a language switch.
- [x] The Aqua Line's Hindi names: Wikidata's labels for its 21 stations (NMRC gives none, OSM has
  2), in `fetch_nmrc_timetable.py`.
- [x] National holidays: DMRC and NMRC run the Sunday timetable and fares then. A list of dates, so
  "Jump to now" picks Sunday on those days. The fares: DMRC (New Indian Express, 25 Aug 2025) and
  NMRC (its fare table) charge Sunday fares on Republic Day, Independence Day and Gandhi Jayanti,
  and the station card and trip card say so on those dates by the clock (`holidayOn` in fare.js).
  The timetable is not changed: no source says DMRC runs its Sunday timetable then, and it often
  runs special hours instead (from 04:00 on Republic Day 2024, The Statesman).
- [x] Smart card fares: NMRC gives 10% off with a smart card; DMRC has its own smart card and
  off-peak discounts. Check DMRC's rules, then show the card fare beside the token fare. DMRC: 10%
  off every journey, 10% more leaving off peak (before 08:00, 12:00-17:00, after 21:00, Monday to
  Saturday; New Indian Express and Metro Rail News, 25 Aug 2025). Shown on the station card and
  the trip card (`cardFare` in fare.js); not for trips on the Airport Express, Rapid Metro, or the
  Aqua Line with DMRC's lines, whose card rules are not published together.
- [ ] Depots: trains come out of the depots before the first departures and go back in after the
  last, on OSM's yard tracks (473 mapped in Delhi), instead of appearing and vanishing at a terminus.
  Not done: no source says which trains go to which depot, or when; drawing it would be guessed.
- [ ] OSM's own platform outlines at the stations that have them (about 30), in place of the
  standard ones. OSM maps them as areas at 6 stations; the other 23 are lines, which say where a
  platform is but not its shape (their type is used already: island or side).
- [x] Dwell time: 30 s at every stop, from the owner's own timing at RMGL (Rapid Metro, Dec 2026:
  train stops, doors open and shut, train moves off), which matches NMRC's "upto 30 seconds". The
  owner found the OTD GTFS does not work well, so it is not used.
- [ ] Dwell time by station: every stop is 30 s now; interchanges and termini stand longer. Not
  done: DMRC's journey planner has a train leave each station at the second it arrives (checked at
  Kashmere Gate, Rajiv Chowk, Hauz Khas, Mandi House and others on 3 Dec 2026), so it has no dwell
  times to read, and no published source was found. Searched again on 4 Dec 2026: no DMRC figure in
  the press or Wikipedia; NMRC says its trains stop "for upto 30 seconds" (Do's and Don'ts page).
  The one source with real times is DMRC's GTFS on Open Transit Data Delhi (otd.delhi.gov.in,
  411,686 stop times, last updated 10 Aug 2023): its download asks for a usage type and acceptance
  of OTD's terms, a decision for the project owner.

## Round 3: plan a trip

- [ ] Ride this trip: the camera follows the white ring from start to end, through the changes,
  with the clock sped up, like "Play the day" for one journey.
- [ ] Arrive by a time, not only leave now; and fastest or fewest changes.
- [ ] The trip in the link (`#trip=A,B`), opened with it.
- [ ] Platform and door side for each leg (the follow bar knows them).
- [ ] A warning when a late trip's change misses the last train (the station card's check, for the
  trip).
- [ ] From where I am: the Live panel's position, with the walk to the nearest station first.

## Round 3: trains and animation

- [ ] The sun by the clock: the 3D light's angle and colour from the time of day, using the day's
  sunrise and sunset that weather.js already has.
- [ ] Stock by line: every train is drawn as the Blue Line's stainless-steel stock. At least the
  Airport Express's CAF trains and Rapid Metro's Siemens cars in their own colours and shape.
- [ ] Passengers boarding: people on the platform walk to the doors while they are open.

## Round 3: interaction and design

- [x] Install as an app: a web app manifest and icons, now that sw.js keeps the page offline.
- [x] Keyboard shortcuts: space to play and pause, arrow keys to step the clock.
- [x] Type a time: a time box beside the slider.
- [x] Embed mode: `?embed` hides the panel, for putting the map in a page.
- [x] Save a video: record the canvas while "Play the day" runs, beside "Save a picture".
- [x] Report a wrong time: a link in About that opens a GitHub issue filled in with the view's link.
  Corrections without a server.
- [x] Loading progress: a bar while the 2.3 MB of data loads, and while the 3D builds.

## Round 3: speed

- [x] A smaller `schedule.json`: written compactly, 653 KB to 258 KB (22 KB gzipped, as Pages sends
  it, from 31 KB). Minute offsets would lose the seconds 12,247 of the 15,966 departures carry; second
  offsets would take it to 6.5 KB gzipped, not worth changing five readers and writers for 15 KB.
- [x] Build the trip planner's timetable when the card opens, or in a worker, not on the first plan
  (about 100 ms).

## Round 3: engineering and upkeep

- [ ] End-to-end tests in CI (`tests/e2e`): open the page, follow a train, driver's view, plan a
  trip, fold the trip card on a phone. The checks run by hand so far.
- [ ] Lighthouse itself in CI, now that the runner is Ubuntu 24.04 with Chrome.
- [ ] Dependabot for the pinned GitHub Actions.
- [ ] A picture or short animation at the top of the README, made with "Save a picture".
- [ ] Watch the first runs of the Tests workflow and the monthly data refresh; neither has passed
  yet.
