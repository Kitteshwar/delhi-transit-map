# Delhi Metro, scheduled, in 3D

A browser map of the whole Delhi Metro with every train running to a timetable: trains in 3D on
their viaducts and in their tunnels, at their real stations, built from DMRC's own station and
run-time data and OpenStreetMap's track. **The timetable is an estimate, not DMRC's**: no
published timetable exists, so train positions are modelled.

**Live:** [kitteshwar.github.io/delhi-transit-map/web/](https://kitteshwar.github.io/delhi-transit-map/web/)

## Features

- **Every DMRC line**: all 13 passenger line codes in DMRC's API, Airport Express and Rapid
  Metro Gurugram included. Noida's Aqua Line is run by NMRC and not included.
- **Trains on DMRC's timetable**: every departure comes from DMRC's journey planner, the same
  next-train times its app shows. Each train accelerates and brakes at 1 m/s², waits 30 s at each
  station and keeps to DMRC's station-to-station times. Trains that DMRC starts or turns back part
  way along (Yellow Line trains from Vishwavidyalaya, Red Line ones from Dilshad Garden) do the
  same on the map, and the station card says where such a train ends. Pink Line trains go round
  the ring continuously. A time slider, 1x to 300x speed, weekday, Saturday and Sunday timetables,
  and a Now button.
- **A first look**: the map opens on the whole network and draws each line in from one end to the
  other, then the stations and the trains fade in, with one line saying what it shows (with
  reduced motion, all of it at once). Trains running now is the panel's big number. Play the day runs 05:00 to
  01:00 in a minute over the whole network. Zoomed out, each train is a dot in its line's colour.
- **Save a video**: plays the day and records the map as it runs, saved as a WebM (MP4 in Safari)
  when the day ends or you stop it.
- **Type a time** in the box beside the slider; Space plays and pauses, and the left and right
  arrows step the clock a minute (ten with Shift).
- **Install it as an app** from the browser's menu; it keeps working offline.
- **Embed it**: `web/?embed` is the map alone, without the panel, for an iframe in another page.
- **Report a wrong time** (in About) opens a GitHub issue with the link to the view you are looking at.
- **Save a picture**: a PNG of the map beside the panel, with the time, the timetable day and the
  trains running in a strip below it, and the credits.
- **Share a view**: the address carries the time, day, camera and the open station or followed
  train, so a copied link (Copy a link to this view) opens the same view.
- **Line status**: a line DMRC does not report as running normally says so in the legend, with
  the date the data was fetched (the browser cannot ask DMRC itself: its API refuses other sites).
- **The line in 3D**: viaducts 12 m up with piers, tunnels 16 m down seen through the map, lines that
  cross at the same level 10 m over or under each other (in the order OSM's layer tags give), ramps
  between them, broad-gauge rails on sleepers, overhead wires and masts, and a third rail for Rapid
  Metro. Curves are rounded so wheels follow the rails.
- **Trains like DMRC's**: stainless-steel cars with a rounded cab, the DMRC logo, a band in the
  line's colour, pink door panels on the women's coach, pantographs, and lamps lit at the front and
  red at the back. Doors slide open on the platform side while a train stands at a station. Each line runs its real number of coaches (see the table).
- **Stations as built**: an island platform between the tracks or one beside each, as Wikipedia's
  article on the station says (51 island, 139 side); where OSM draws an island station's tracks too
  close for its platform, both part round it. Stations Wikipedia gives a depth for (9, Hauz Khas
  29 m, Chawri Bazar 25 m among them) sit at that depth, the track sloping down to them. Where OSM
  maps a station's building or area (73 outlines at 66 stations), its outline is the station's tap
  area. Where a line passes under a viaduct running the same way, portal frames straddle it
  (Haiderpur Badli Mor); one crossing square on is spanned to the next pier.
- **Stations**: platforms with a yellow edge strip, columns under an arched roof, a concourse on
  piers under the raised ones. Entrances stand where OpenStreetMap maps them (517 at 156 of 254
  stations): underground, a glass pavilion over a shaft and a passage to the station; raised, an
  escalator up to the concourse and a foot bridge to it. Stations OSM has no entrances for get two
  stand-in pavilions (underground) or none (raised). At interchanges a
  walkway and lift towers sketch how the lines' platforms join (stacked platforms by one tower, two
  raised stations by a glazed foot bridge, others by a covered way along the street or a passage
  underground; the real passages are not mapped), and
  the station's popup gives DMRC's walking time for each change.
- **Up close**: wheels turn with the train's speed and cars lean into curves. From zoom 16.5,
  passengers gather on the platforms (more in the 08:00-10:00 and 17:00-20:00 peaks, a guessed
  shape of the day) and board while the doors are open.
- **Night**: after sunset by the map's clock, the basemap dims and car windows, lamps and
  concourses light up. Sunrise and sunset are Open-Meteo's for the day, or worked out for Delhi
  and the date when the page cannot reach it.
- **Weather**: Open-Meteo's hourly weather at five points across the network (Dwarka, Rajiv Chowk,
  Noida, Gurugram, Rohini), blended for the middle of the view and read by the map's clock on
  today's date. Haze and fog dim the view towards the horizon, rain falls (not with reduced
  motion), and the panel says what it is and the temperature. Open-Meteo is free, needs no key and
  answers browsers, so this works from GitHub Pages. Its grid is about 10 km.
- **Trains up close, round 2**: through the windows the inside of each car shows, with benches,
  grab poles, ceiling lights and a lit route strip over each door in the line's colour, and
  standing passengers at the peaks. In tunnel the headlamps light the track ahead and the windows
  light the tunnel walls. The pantographs spark now and then.
- **Turning back at the ends**: a train that ends its run at a line's end goes on past the
  platform onto the other track, waits at its platform, and is the train that next leaves from
  there, so a followed train carries on back down the line. At 10 ends (Rithala, Samaypur Badli,
  Noida Electronic City, Yamuna Bank, Satguru Ram Singh Marg, Shiv Vihar, Maujpur-Babarpur,
  Botanical Garden, Rapid Metro's Sector 55-56 and the Aqua Line's Depot) it does so on OpenStreetMap's own tail tracks and
  crossovers: out past the crossover, a minute to change ends, and back over it. At the others OSM
  maps no track past the platforms joined to the other track, so both tracks carry on into a
  standard loop of 60 m radius at the end's height, drawn like the rest of the track. Rapid
  Metro's Cyber City end, where its tracks end 693 m apart, gets neither. Trains that turn back part way along (Yellow Line
  trains at Vishwavidyalaya, for one) wait with their lamps swapped and move across as they leave.
- **Driver's view**: while following a train, the camera can ride ahead of its cab at a driver's
  eye height, looking down the line. Underground it rides above the train instead, as
  MapLibre's camera cannot go below ground.
- **Sound**: with Sound on, a followed train plays the door chime and the doors-closing
  announcement, and sounds its horn 150 m before a tunnel mouth, at 1x and 10x.
- **Panel**: a rail on the left on desktop, a sheet on phones that you drag by its grip and that
  settles closed, at half the screen or open. Each line in the legend is a strip map with its
  running trains as dots, one way above the line and the other below; click a dot to follow that
  train, or a line's name to pick it out (the other lines fade and the camera fits it).
- **The shape of the day**: over the time slider, trains running every five minutes, darker up to
  the map's time; click it to go to that time.
- **Back to level**: a compass turns and tilts the map back, and a button returns to the whole
  network.
- **Drop a pin**: hold still on the map and a pin names the nearest station, how far it is in a
  straight line and an estimated walk (a third longer, at 80 m a minute).
- **Display settings**: Reduce motion pauses the clock and jumps the camera instead of flying it
  (on by default when the system asks for reduced motion). High contrast darkens the light line
  colours. Dark theme (the system's choice until changed) darkens the panel and turns the basemap
  dark, apart from the night dimming. Tab to the map to move it with the keyboard.
- **Line roundels**: each line's number on its colour (A for the Airport Express, R for Rapid
  Metro), in the legend, the search results and the station card.
- **Where to tap**: every station has a route-map stop and its name; from close in, an outline in
  its line's colour round its platforms and roof marks the area a tap opens. Under the pointer, and
  while its card is open, the outline fills in.
- **Find a station, line or place**: search by a station's name, OSM spelling or code, by a line,
  or by one of 200 places OSM maps near the stations (Connaught Place, Red Fort, Terminal 3), and
  the last five choices come back when the box is empty. A station's card has the next three trains
  each way, counting down by the map's clock (tap one to follow it), the first and last train,
  DMRC's walking time for each change of line, OSM's gate numbers and DMRC's opening hours. A place
  drops a pin and opens its nearest station.
- **Follow a train**: click a train and the camera rides with it, turning with the track, with its
  destination and next stop in a bar, the platform it uses there (DMRC's list) and the side its
  doors open. Dragging or turning the map stops it.
- **For riders**: a station card works out the fare to any other station as DMRC does (distance
  slabs over the shortest way, a slab cheaper on Sundays; checked against 677 answers from DMRC's
  journey planner, 661 the same, the rest one slab out where a trip ends at a slab's edge). The
  Airport Express and Rapid Metro price by DMRC's own tables (`fetch_dmrc_fares.py`), and a trip
  that uses them pays each part apart, as the planner does (Rajiv Chowk to Terminal 3 is ₹11 on
  the Yellow Line plus ₹64). It shows the way and its changes.
  It counts the lifts and escalators and names the ones DMRC lists as not working (as of the
  network fetch), and lists the changes of line that the last train each way reaches too late
  for. A pink patch on each platform marks where the women's coach stops (none on Rapid Metro,
  which has no women's coach). "I'm at a station" opens that station's card. The card gives the
  station's Hindi name, and from DMRC: its gates (step-free or not, closed), parking, toilets,
  drinking water, ATMs, medical help, ticket machines, food and police, nearby places with walking
  minutes, and the station's phone numbers. The fare with a smart card is beside the token fare
  (10% off, 20% leaving off peak Monday to Saturday), and on Republic Day, Independence Day and
  Gandhi Jayanti the fares are Sunday's.
- **Plan a trip**: from the panel or a station's card, the fastest way between two stations by the
  map's clock and the timetable it runs (`web/plan.js`: every train's hop between stops, scanned in
  order of leaving), with DMRC's walking time at each change of line (two minutes where DMRC gives
  none, marked "about"), drawn on the map with DMRC's fare. While it is open the rest of the network
  is hidden (other track, stations and train dots), and the trip draws itself in from where it starts
  to where it ends, as the lines do when the map opens; closing it brings the network back. A white ring rides it: on the front of
  each train it takes, at the station while it waits, along the foot bridge when it walks. A time
  in the list follows that train. On a phone the card sits over the sheet's bar; swiped down it
  folds to its one-line summary, swiped up it opens again. Rajiv Chowk to Noida Sector 51 at 08:30
  on a weekday: the 08:31 Blue Line to Sector 52, the skywalk, arriving 09:14, ₹43.
- **The city around it**: OSM's buildings in 3D from close in, from OpenFreeMap's vector tiles.
- **Live from where you are (optional)**: tap "I'm at a station" when your train pulls in, or
  "I'm on a train" to follow it by GPS, and the map runs that train as late or early as it really
  is. On a train you can give your coach number (1 is the front, the women's coach), so the map
  knows how far back in the train you are. Your location is read only after you tap and never
  leaves your browser.
- **Fast**: simple cars when zoomed out; closer in, only cars in view are drawn in full. Rails are
  built only near the view. It renders at the screen's refresh rate, with an fps readout.
- **Phone layout**: the panel folds away to leave the screen to the map.

## Where the data comes from

```mermaid
flowchart LR
  DMRC["DMRC API<br/>stations, line order,<br/>station-to-station times"] --> X[extract_dmrc_network.py] --> N[("data/network.json")]
  OSM["OpenStreetMap<br/>via Overpass:<br/>track, stops, platforms,<br/>tunnel and bridge tags"] --> F[fetch_osm_track.py] --> T[("data/track/LINE.geojson")]
  N --> F
  OSM --> E[fetch_osm_entrances.py] --> EN[("data/entrances.json")]
  T --> E
  EN --> W
  OSM --> TB[fetch_osm_turnbacks.py] --> TJ[("data/turnbacks.json")]
  T --> TB
  TJ --> W
  OSM --> PL[fetch_osm_places.py] --> PJ[("data/places.json")]
  T --> PL
  PJ --> W
  H["config/headways.json<br/>estimated headways"] --> S[headways.py] --> SC[("data/schedule.json")]
  N --> S
  DMRC --> D[fetch_dmrc_timetable.py] --> SC
  NMRC["NMRC's Train Timings page<br/>first and last trains,<br/>headways, fares"] --> NM[fetch_nmrc_timetable.py] --> NJ[("data/nmrc.json")]
  OSM --> NM
  NJ --> F
  NJ --> W
  T --> D
  C["config/consists.json<br/>coaches, power"] --> W
  N --> W["web/index.html<br/>load.js, panel.js, camera.js, story.js,<br/>plan.js, motion.js, scene.js, train3d.js,<br/>search.js, ui.js, weather.js, fare.js"]
  OM["Open-Meteo<br/>hourly weather,<br/>sunrise and sunset"] --> W
  T --> W
  SC --> W
```

| Source | What it gives | Where it lands | As of |
|---|---|---|---|
| DMRC's website API (undocumented) | 254 stations with their Hindi names, each line's station order, station-to-station run times | `data/network.json` | 2026-12-03 |
| DMRC's website API (undocumented) | Each station's gates, parking, facilities, nearby places and phone numbers | `data/station_details.json` | 2026-12-03 |
| OpenStreetMap, through Overpass | Track geometry, stop positions, platform outlines, tunnel and viaduct stretches | `data/track/*.geojson` | 2026-11-24 (Blue Line 2026-11-18) |
| OpenStreetMap, through Overpass | Station entrances (railway=subway_entrance) and their gate numbers | `data/entrances.json` | 2026-11-26 |
| OpenStreetMap, through Overpass | Tail tracks and crossovers past 10 line ends' platforms, as a way for trains to turn back | `data/turnbacks.json` | 2026-12-02 |
| OpenStreetMap, through Overpass | 200 notable places (with a wikidata tag) within 1.5 km of 91 stations, for the search | `data/places.json` | 2026-11-30 |
| OpenFreeMap (OpenMapTiles schema, OSM data) | The basemap's vector tiles (drawn with OpenFreeMap's Positron and Dark styles), building outlines and heights, loaded live | `web/basemap.json` holds the styles' layers | live (styles 2026-12-02) |
| [Open-Meteo](https://open-meteo.com) (CC BY 4.0) | Hourly temperature, rain, visibility and conditions, and the day's sunrise and sunset, loaded live | not stored | live |
| English Wikipedia station articles (CC BY-SA), found from OSM's station nodes; OSM | Island or side platforms (OSM's own platforms at 20 stations, Wikipedia's elsewhere), depths underground; station building and area outlines | `data/stations.json` | 2026-12-02 |
| OpenStreetMap, through Overpass | The foot bridge and skywalk ways for the 2 changes between different stations | `data/walks.json` | 2026-12-02 |
| DMRC press releases, Wikipedia | Coaches per train, third-rail power on Rapid Metro | `config/consists.json` (sources inside) | 2026-11 |
| DMRC's journey planner (undocumented) | Every departure, and where each train starts and ends, for 3, 5 and 6 Dec 2026 (weekday, Saturday, Sunday) | `data/schedule.json` | 2026-12-02 |
| NMRC's Train Timings page (nmrcnoida.com) | The Aqua Line's first and last train at each station, its headways and its fare table; station positions from OSM | `data/nmrc.json` | 2026-12-02 |
| DMRC press releases, then estimates | The fallback timetable, for a direction the planner gives no trains for | `config/headways.json` (sources inside) | 2026-11 |

Viaduct height, tunnel depth (but for the 9 stations with a published depth), platform and car
sizes are typical values, not surveyed. No source gives viaduct heights per station.

## The network in numbers

| Line | Code | Stations | Length (km) | Viaduct | Tunnel | At grade | Coaches | Power | End to end (min) | Headway 08-10 (s) | Most trains at once |
|---|---|--:|--:|--:|--:|--:|--:|---|--:|--:|--:|
| Red Line | LN1 | 29 | 33.6 | 28.8 | 0.2 | 4.5 | 8 | 25 kV overhead | 58 | 147 | 30 |
| Yellow Line | LN2 | 37 | 47.8 | 24.4 | 23.2 | 0.2 | 8 | 25 kV overhead | 83 | 135 | 56 |
| Blue Line | LN3 | 50 | 55.6 | 50.4 | 3.4 | 1.9 | 8 | 25 kV overhead | 107 | 171 | 70 |
| Blue Line | LN4 | 8 | 8.4 | 7.8 | 0.0 | 0.6 | 8 | 25 kV overhead | 17 | 342 | 8 |
| Green Line | LN5 | 22 | 24.8 | 24.8 | 0.0 | 0.0 | 4 | 25 kV overhead | 45 | 227 | 21 |
| Violet Line | LN6 | 34 | 44.9 | 30.8 | 14.1 | 0.0 | 6 | 25 kV overhead | 78 | 204 | 40 |
| Pink Line | LN7 | 43 | 67.7 | 48.2 | 18.1 | 1.4 | 6 | 25 kV overhead | 117\* | 209 | 52 |
| Pink (Ext.) | LN7EXTN | 4 | 4.2 | 4.2 | 0.0 | 0.0 | 6 | 25 kV overhead | 6 | 350 | 4 |
| Magenta Line | LN8 | 26 | 38.2 | 13.9 | 24.0 | 0.4 | 6 | 25 kV overhead | 74\* | 243 | 28 |
| Magenta (Ext.) | LN8EXTN | 7 | 9.4 | 9.4 | 0.0 | 0.0 | 6 | 25 kV overhead | 11\* | 320 | 5 |
| Grey Line | LN9 | 4 | 4.9 | 2.6 | 2.1 | 0.2 | 6 | 25 kV overhead | 11 | 450 | 4 |
| Airport Express | LN10 | 7 | 23.7 | 7.6 | 16.1 | 0.0 | 6 | 25 kV overhead | 21 | 600 | 6 |
| Rapid Metro | LN11 | 11 | 12.1 | 12.1 | 0.0 | 0.0 | 3 | 750 V third rail | 21 | 360 | 7 |

- **Stations** are counted by DMRC code. Interchanges count once per line. The map has
  254 different stations.
- **Length** is one direction's track as OSM maps it. It includes the run on to terminal
  platforms, and 300 m past the end where an extension shares its parent line's route. That is
  about 375 km in all. Green Line figures are for its main route: its Kirti Nagar branch
  adds 2 stations and 1.4 km.
- **End to end** adds up DMRC's station-to-station times, one dwell each. \* One hop's DMRC time
  is implausible (2 s or 720 s), so it is replaced by its length at the line's median speed.
- **Headway 08-10** is the median gap between trains past the line's middle station between 08:00
  and 10:00 in the forward direction, and **most trains at once** the most on the line at one time
  in the day, both from DMRC's timetable with short trips as short. They add up to 331 trains,
  under DMRC's fleet of about 350 (DMRC, Nov 2024), which leaves spares. The Pink Line counts each
  lap as one trip.

## Run it locally

```
python3 -m http.server 8765 --bind 127.0.0.1   # then open http://127.0.0.1:8765/web/
```

To rebuild the data: `extract_dmrc_network.py`, then
`fetch_osm_track.py --line LN1 --line LN2 ...`, then `fetch_nmrc_timetable.py` and
`fetch_osm_track.py --network data/nmrc.json --line AQUA`, then `fetch_osm_entrances.py`, `fetch_osm_turnbacks.py`, `fetch_dmrc_fares.py`, `fetch_osm_places.py`, `fetch_station_facts.py`, `fetch_osm_walks.py`, `headways.py` and
`fetch_dmrc_timetable.py`; `check_dmrc.py` says when DMRC has changed since. `refresh_data.sh`
runs them all in that order, then the tests, and carries on past a step that fails; a GitHub Action
(`.github/workflows/refresh-data.yml`) runs it on the 1st of each month and opens a pull request
with what changed. Tests: `python3 -m unittest discover -s tests` and `node --test tests/*.mjs`,
and screenshots of four fixed views against `tests/visual/*.png`:

```
node tests/visual/run.mjs            # with the server above running; needs playwright-core
node tests/visual/run.mjs --update   # after a change that is meant to change the picture
node tests/perf/run.mjs              # the performance budget, tests/perf/budget.json
```

The performance budget measures what costs a phone, in a way that comes out the same on any
machine: the WebGL draw calls and triangles per frame at three fixed views (counted with the clock
paused, so they change only when the code does), and the script time per frame of the page's own
work with the CPU slowed 4 times (placing the trains, and the 3D layer filling its meshes). Frames
per second are not measured: without a GPU they say nothing about a phone. On 2 Dec 2026 the
whole network drew 77 calls and 63,000 triangles a frame (867,000 before the stations, viaducts
and tunnels were left out below zoom 12), Rajiv Chowk close in 270 calls and 1.9 million, 430,000
of them the overhead line's 11,930 masts; the page's frame took about 35 ms and the 3D layer 6-7 ms at 4x slower. `--update` sets
the budget from a run, with 5% headroom on the counts and double on the times.

All three run on every push (`.github/workflows/test.yml`). The page keeps itself for offline use
(`web/sw.js`): its own files come from the network while there is one, so an edit shows on the
next reload; the basemap's tiles, fonts and sprites come from the browser's copy first.

The page needs no build step: MapLibre GL JS and three.js are in `web/vendor/`, and only the
basemap tiles, fonts and the weather come from other sites. See `CONTRIBUTING.md`.

## Credits and licence

Track, stations and the map background (c) OpenStreetMap contributors, ODbL; the background is
OpenFreeMap's vector tiles drawn with its Positron and Dark styles (`web/basemap.json`, from
`fetch_basemap.py`), after OpenMapTiles' Positron and Dark Matter. Station order and
run times from DMRC. [three.js](https://threejs.org) (MIT) is in `web/vendor/`; the Hind typeface
(Indian Type Foundry, SIL Open Font License, see `web/fonts/OFL.txt`) is in `web/fonts/`, with
the map's Noto Sans label glyphs from OpenFreeMap (Google, SIL Open Font License) in `web/fonts/glyphs/`;
[MapLibre GL JS](https://maplibre.org) 6.20.0 (BSD, see `web/vendor/maplibre-gl.LICENSE.txt`) is in `web/vendor/` too. This project's code is GPL-3.0
(see `LICENSE`).

## extract_dmrc_network.py

Builds `data/network.json` from the JSON API behind delhimetrorail.com
(`https://backend.delhimetrorail.com/api/v2/en`, undocumented, Cloudflare wants a `Referer`).

```
python3 extract_dmrc_network.py            # ~530 requests on a cold cache, about a minute
python3 extract_dmrc_network.py --refresh  # ignore the 24 h response cache in .cache/dmrc
python3 -m unittest discover -s tests      # offline tests
```

Exit code 2 when a line has a station not reachable from its prev/next data, a hop with
no time, or a line whose hop times do not add up to the planner's end-to-end time.

### What it does

1. `station_list`, then `station/{code}` for each: coordinates, type, interchange flag,
   opening/closing hours, and the prev/next station per line.
2. Per line in `line_list`: turn the prev/next declarations into directed edges and walk
   every root-to-leaf path. One path = one **pattern**. Green Line has two (Inderlok and
   Kirti Nagar both feed Ashok Park Main). Blue is two DMRC lines (LN3 Dwarka Sec 21-Noida
   Electronic City, LN4 Yamuna Bank-Vaishali); the Vaishali trains run through onto LN3 in
   practice, which is a timetable fact, not a topology one.
3. Per adjacent pair: `station_route/{a}/{b}/least-distance/{date}`. The answer must be one
   two-stop segment on the same line. Karkardooma-Anand Vihar is adjacent on Blue *and* Pink
   and the planner always answers Blue, so the Pink hop is measured as the three-hop span
   around it minus its two known neighbours (`measured_as_span`).
4. Loops: DMRC's prev/next data leaves two loops open, the Pink ring (Maujpur-Babarpur back to
   Yamuna Vihar) and the Rapid Metro loop (Phase 3 back to Phase 2). For a single-pattern line
   the planner is asked for last -> first stop; when its first step goes to an earlier stop of
   the pattern, the pattern ends on that stop and `loop: true` is set, so Rapid Metro reads
   `S55 ... SKRP, DL2, BEL, GAT, MAL, DL3, DL2`. A loop declared in prev/next data is kept the
   same way.
5. Check: for every pattern (a loop up to its last new station), planner end-to-end time on
   that line against the sum of its hops. They match to the second, so each hop is run time plus one dwell
   (`hop_seconds_include_one_dwell`). Where the planner prefers a route over other lines the
   check is reported as not comparable.
6. Hops outside 45-600 s are kept but marked `suspect` (DMRC's data has 2 s and 720 s hops).
7. Interchanges: for each pair of lines at a station (a branch and its own line, such as LN4
   with LN3, does not count), and for Dhaula Kuan's foot bridge to Durgabai Deshmukh South Campus
   (the hidden line LN12), the planner is asked for trips from a neighbour on one line to a
   neighbour on the other until one changes there. The change takes the later legs'
   `station_interchange_time` plus the bridge walk: 5 or 10 minutes at most stations, 25 at
   Dhaula Kuan, and 0 (none given) at Haiderpur Badli Mor, Majlis Park and Madhuban Chowk.

### Output shape

```json
{
  "generated_at": "...", "source": "...", "route_date": "YYYY-MM-DD",
  "hop_seconds_include_one_dwell": true,
  "stations": {"KG": {"name": "KASHMERE GATE", "lat": 28.6675, "lon": 77.2282, "type": "Underground",
                      "interchange": true, "opening_time": "05:20:00", "closing_time": "23:47:00",
                      "lines": ["LN2", "LN1", "LN6"]}},
  "lines": [{"code": "LN2", "name": "Line 2", "color_name": "Yellow Line", "color": "#f6d71a",
             "status": "Normal Service", "dmrc_termini": ["...", "..."],
             "patterns": [["SPBI", "RISE", "..."]], "loop": false,
             "hops": [{"from": "SPBI", "to": "RISE", "seconds": 124}],
             "check": [{"from": "SPBI", "to": "HCC", "stops": 37, "sum_of_hops": 5002,
                        "planner_direct_same_line": 5002}]}],
  "interchanges": [{"from": "KG", "to": "KG", "lines": ["LN2", "LN1"], "minutes": 10.0, "via": []},
                   {"from": "DDSC", "to": "DKV", "lines": ["LN7", "LN10"], "minutes": 25.0, "via": ["LN12"]}],
  "warnings": ["..."]
}
```

Not included on purpose: platforms (DMRC only has platform numbers; `fetch_osm_track.py` gets
them from OSM),
the FOB pseudo-line as a line (hidden on the DMRC site; it appears only as an interchange) and the Badli depot pseudo-station. Hops carry no
direction: the planner runs the Rapid Metro loop one way (Phase 3 to Moulsari Avenue goes the
long way round), which network.json does not record yet.

## fetch_osm_track.py

Builds `data/track/<LINE>.geojson`: per line and direction, the track as one line with distance
along it, DMRC's stations placed on it, platform extents and the tunnel/elevated stretches. Reads
station order and hop times from `data/network.json`, so run `extract_dmrc_network.py` first.
Geometry comes from OpenStreetMap through one Overpass query.

```
python3 fetch_osm_track.py                       # Blue Line (LN3 and LN4), about a minute cold
python3 fetch_osm_track.py --line LN2 --line LN7EXTN --line LN11  # other lines
python3 fetch_osm_track.py --refresh             # ignore the 24 h answer cache in .cache/osm
```

`--line` takes any line in `data/network.json` with a known OSM route: a numbered line (`LN<n>`)
is the Delhi Metro route whose `ref` is that number, an extension (`LN7EXTN`) is found on its
parent line's routes, `LN10` is `ref=AEx` and `LN11` is network `Rapid Metro Gurgaon`, `ref=RMGL`.
Every line has been run (OSM data of 24 Nov 2026; Blue Line of 18 Nov). Exit code 2 when a pattern direction has no OSM route that pairs with it, the route's
track has a gap, a DMRC station name does not match its OSM stop, or a stop is not past the one
before it along the track. Everything else is a warning, printed and kept in the file.

### What it does

1. Fetches the Delhi Metro `route=subway` relations with that `ref`, their track ways and stop
   nodes, and every `railway=platform` / `public_transport=platform` way within 60 m of a stop.
2. Joins each relation's ways into one line in travel order and measures distance along it
   (`s`, metres). A way that does not start where the last one ended is a gap.
3. At a terminus where OSM's track ends partway along the platform (it usually stops at the stop
   node), runs the track on straight to the platform's far end. The metres added before the
   start and past the end are `extended_m`; that piece takes the tags of the way next to it.
4. Pairs a run of the relation's stop nodes with a DMRC pattern by position in the list, forward
   or reversed, whichever leaves the lowest median DMRC-to-OSM offset under 300 m. By order, not
   by distance, because a few DMRC coordinates are far off (Dwarka Mor: 812 m). Warns over 100 m.
   The run can be part of the relation: the Pink Line extension (Maujpur to Shiv Vihar) and the
   Green Line's Kirti Nagar branch share their routes with other stops. A ring (LN7 starts and
   ends at Yamuna Vihar) may start at any of its stations, and is started where OSM starts it,
   at Maujpur. The track is then cut to 300 m either side of the run's first and last stop.
   A station whose OSM name differs from DMRC's but whose position matches is listed in
   `OSM_NAMES` and not reported (DMRC's North Pitampura is OSM's "Haiderpur Village", 170 m off).
5. For each stop, the platform within 30 m of its node, as `s_start`-`s_end` along the track.
   Under 120 m is `partial` (OSM maps a fragment; Blue Line platforms are about 180 m).
6. Tunnel, elevated (`bridge=*`) and at-grade runs from the way tags, and per hop the track
   metres against DMRC's seconds as average km/h, warning outside 15-80 km/h. A hop that
   `network.json` marks `suspect` (DMRC gives 2 s or 720 s) gets its track metres at the
   direction's median hop speed instead, marked `estimated` (LN8 Krishna Park Extension to
   Janakpuri West: 720 s replaced by 248 s for 2,250 m).

### Output shape

A GeoJSON FeatureCollection; open it in geojson.io or QGIS to check it by eye. Values below are
real ones from LN3 and LN4, shortened.

```json
{
  "type": "FeatureCollection", "generated_at": "...", "osm_base": "...", "attribution": "...",
  "warnings": ["..."],
  "features": [
    {"geometry": {"type": "LineString", "coordinates": [[77.058427, 28.55201], "..."]},
     "properties": {"kind": "track", "line": "LN3", "pattern": 0, "direction": "forward",
                    "from": "DSTO", "to": "NECC", "osm_relation": 8037669, "osm_name": "...",
                    "length_m": 55644.0, "extended_m": [0.0, 0.0], "s": [0.0, 420.8, "..."],
                    "structure": [[0.0, 1027.4, "tunnel", -2], "..."],
                    "hops": [{"from": "DSTO", "to": "DSET", "track_m": 1751.1, "seconds": 181, "avg_kmh": 34.8}]}},
    {"geometry": {"type": "Point", "coordinates": [77.267951, 28.623307]},
     "properties": {"kind": "stop", "line": "LN4", "pattern": 0, "direction": "forward", "seq": 0,
                    "code": "YB", "name": "YAMUNA BANK", "osm_name": "Yamuna Bank",
                    "osm_node": 5737168028, "s": 97.5, "dmrc_offset_m": 5.1,
                    "platform": {"osm_way": 696173227, "s_start": 0.0, "s_end": 179.3, "length_m": 179.3, "partial": false}}}
  ]
}
```

`direction` is relative to the DMRC pattern: `forward` runs the pattern's stops in order, and
`reverse` runs them back. `platform` is `null` where OSM maps none.

Blue Line as of OSM data from 18 Nov 2026: LN3 55.6 km (3.4 km tunnel, 50.4 km elevated) with a
full platform at 6 of 50 stations; LN4 8.4 km with 3 of 8. Stop nodes sit mid-platform (83-106 m
from a platform end), so a train's front stops about half a train length past its stop node.

Track, stops and platforms are (c) OpenStreetMap contributors under the ODbL: credit OSM wherever
they are shown or published.

## fetch_osm_entrances.py

Asks Overpass for every `railway=subway_entrance` node in the Delhi NCR box and gives each to the
station whose OSM stop node (from `data/track/*.geojson`) is nearest, within 250 m, keeping its
gate number (`ref`) where OSM has one. Writes `data/entrances.json`:
`{"stations": {"RCK": [{"at": [77.2193402, 28.6340158], "ref": "2"}, ...]}}`. Entrances (c) OpenStreetMap
contributors, ODbL.

## fetch_osm_turnbacks.py

For each end of each line (rings excepted), looks on OSM's subway, light-rail and monorail ways
for how a train turns back: from where the arriving train's front stops to where the departing
train's front stands, either straight round a loop, or out past a joint (a crossover or a
turnout) to a point a train's length and 15 m beyond it, then back through the joint onto the
other track. Trains take no joint sharper than 35 degrees. Writes `data/turnbacks.json`:
`{"ends": [{"line": "LN1", "station": "RI", "kind": "reverse", "legs": [[[lon, lat], ...], [...]], "skip": 198}, ...]}`,
the second leg's first `skip` metres retracing the first's end. Track (c) OpenStreetMap
contributors, ODbL.

## fetch_dmrc_fares.py

Asks DMRC's journey planner for every pair of stations on the Airport Express (21 pairs) and Rapid
Metro (55), on a weekday and a Sunday, and writes `data/fares.json`: `{"LN10": {"NDI APOT": 64, ...},
"LN11": {...}}`. Both price the same every day. Rapid Metro's Sector 55-56 to Phase 1 comes back as
₹0 and is left out. Every other fare is worked out in `web/fare.js`.

## fetch_osm_places.py

Asks Overpass for notable places in the Delhi NCR box, those with a `wikidata` tag, of the kinds
riders look for: attractions, museums, monuments and forts, airport terminals, railway stations
(not metro ones), bus stations, universities, hospitals, places of worship, malls, stadiums and
neighbourhoods. Each goes to the station whose stop node is nearest, within 1500 m; a place named
like any station is left out, and of two with one name the nearer is kept. Writes
`data/places.json`:
`{"places": [{"name": "Connaught Place", "alt": ["Rajiv Chowk"], "at": [77.21938, 28.63177], "code": "RCK", "m": 108}, ...]}`,
with `alt` from OSM's other name tags and `m` the straight-line distance. Places (c) OpenStreetMap
contributors, ODbL.

## fetch_station_facts.py

Writes `data/stations.json`. Asks Overpass for OSM's station nodes that name an English Wikipedia
article, and for station building and area outlines (`building=train_station`, `railway=station`,
`public_transport=station` ways); each goes to the station whose stop node is nearest (300 m for a
node, 150 m for an outline's middle). Then fetches the articles, 50 to a request, and reads two
infobox fields: `platform` (Island or Side platform, per line where the field says which, as at
Rajiv Chowk: island for Yellow, side for Blue) and `depth`. Articles are cached in
`.cache/osm/wikipedia.json`.

Where OSM maps a line's platforms at a station (`railway=platform` or `public_transport=platform`
ways, not bus stops), their position against the line's two tracks gives the type instead, and
`platform_source` says `osm`: a platform wholly between the tracks is an island, and a platform
just outside each track (within 6 m) makes side platforms. A station says nothing, and keeps
Wikipedia's type, when a platform fits neither track (OSM's schematic platforms in some tunnels,
as at Mandi House and JLN Stadium, or another line's at a four-track station such as Yamuna Bank),
when one covers both tracks, or when only one track has a platform beside it (at Majlis Park the
Magenta Line's other track is the far side of an island). On 2 Dec 2026 that gave 22 types at 20
stations: the 15 Wikipedia also has all agree, and 7 are new (Noida Sector 51, Azadpur, Lajpat
Nagar, Laxmi Nagar, Mayur Vihar Phase-1, Vishwavidyalaya, Welcome). OSM maps platforms at only
about 30 of the 275 stations.

```
python3 fetch_station_facts.py
```

## fetch_osm_walks.py

Writes `data/walks.json`: the real way for each change of line that is a walk between two
stations, from OSM. For each one, the footways, steps and corridors around the two stations that
are off the street (a bridge, tunnel, cover, indoor, layer or level tag, steps, corridors and
platforms) make a graph, and the walk is its shortest way from within 150 m of one station's stop
to within 150 m of the other's. The page draws the walkway along it, with a lift tower at each
end, and the station card gives its length.

```
python3 fetch_osm_walks.py
```

On 2 Dec 2026: Sector 52 to Noida Sector 51, 466 m over the skywalk (OSM way 1466516027, reported
as 400 m by the Times of India and 460 m by Millennium Post); Durgabai Deshmukh South Campus to
Dhaula Kuan, 1,105 m over the covered foot bridge (OSM ways 740134978 and 691637290), for which
DMRC allows 25 minutes.

## fetch_dmrc_timetable.py

Replaces the estimated departures in `data/schedule.json` with DMRC's. Asked for a trip at a time
of day (`station_route/A/B/least-distance/YYYY-MM-DDTHH:MM:SS.000`), DMRC's journey planner
answers with the next train's departure from A (`new_start_time`). For each line, pattern and
direction it asks for a trip from the first station to the next at 04:00, then one second after
each departure it gets, until the planner gives none: about 9,000 questions in all, cached in
`.cache/dmrc`, two at a time.

Some trains start or end part way along. So the same is done at each direction's middle station
and its last but one, and each train is followed from one to the next by the hop times. A train
that does not turn up where expected is asked about: a trip from A to B at its own departure from
A comes back with it only if it goes on to B, and a trip from an earlier station C to B arrives
with it only if it calls at C, so halving the stretch finds its last and first stop. Where any
train of a direction runs short, `<direction>_stops` lists `[first, last]` stop index per train.
About 11,000 more questions. Loops and rings (Rapid Metro, the Pink Line) are run end to end.

Each day type is asked for on its own date: a weekday and the Saturday and Sunday after it. A
weekend day is first probed (the first trains, and the next from 10:00 and 18:00) and fetched in
full only where the probe differs from the weekday's. For 3, 5 and 6 Dec 2026 that was Magenta,
its extension and Grey on Sundays (from 07:00, with fewer trains) and Rapid Metro on both weekend
days; every other line runs the weekday's times all week. A direction the planner
gives no trains for keeps its estimate; `sources` in the output says which.

```
python3 fetch_dmrc_timetable.py --date 2026-12-03   # a weekday; its Saturday and Sunday too
```

## check_dmrc.py

Checks the data against DMRC now, for the two things that go stale, and exits 1 when either is
off. The network: DMRC's line and station lists against `data/network.json`, so a Phase 4 section
opening (a new line, a terminus that moves, new stations) says to re-run `extract_dmrc_network.py`
and the steps after it. Drift: at 5 stations along each line and direction, the next train the
journey planner has leaving there now, against the map's next one (the stored departure plus the
hop times, as `web/motion.js` runs it). DMRC publishes no live running data, so this measures the
timetable and the hop times, not late trains. About 130 questions, under a minute.

```
python3 check_dmrc.py             # now
python3 check_dmrc.py --at 18:30  # another time today, IST
```

On 2 Dec 2026 at 18:30 the network matched. Of Phase 4, Majlis Park to Maujpur runs as part of
the Pink Line ring, Janakpuri West to RK Ashram is open only as far as Krishna Park Extension,
and Aerocity to Tughlakabad is not on DMRC's list. Over 124 stations the median gap was 40 s and the
largest 353 s (Samaypur Badli-bound Yellow Line trains at Rohini Sector 18, 19), 31 over two minutes: the hop sums run
a few minutes off DMRC's own times along the longer lines, and Rapid Metro's planner now runs every
6 minutes against the 7 min 20 s fetched for 28 Nov.

## fetch_nmrc_timetable.py

Noida Metro's Aqua Line (NMRC, 21 stations, Noida Sector 51 to the Depot), from NMRC's own
[Train Timings](https://www.nmrcnoida.com/Passenger-Information/Metro-Rail/Train-Timings) page, as
`data/nmrc.json`: stations, hops, fares, the change to the Blue Line and the timetable, in the
shapes `network.json` and `schedule.json` use. The page adds them to DMRC's when it loads, so
re-running DMRC's scripts leaves the Aqua Line alone.

```
python3 fetch_nmrc_timetable.py
python3 fetch_osm_track.py --network data/nmrc.json --line AQUA
```

- Hop times are the gaps between the last train's times (given to the second) at one station and
  the next, the mean of the two directions where both are given: 43 minutes end to end.
- Trains leave each end from the first train to the last at NMRC's headways: 6 min 35 s at the
  peak (since 1 Nov 2026) and 10 min off peak, Monday to Friday, from the page. The peak hours
  and the weekend headway are not on it, so they come from NMRC as the press quoted it: the peak
  is 08:00-11:00 and 17:00-20:00 (Hindustan Times, 5 Feb 2021), and Saturdays and Sundays run
  every 15 minutes (Indian Express, 1 Jun 2019; Hindustan Times, 5 Feb 2021). Sunday starts at
  08:00.
- NMRC's first trains show two starting part way, at 06:00 on Monday to Saturday: Noida Sector 142
  towards the Depot and Sector 144 towards Sector 51. A station whose first train comes over two
  minutes before one from the end could reach it starts a train of its own.
- Fares by stations travelled: ₹10 for one, 15 for two, 20 for 3-6, 30 for 7-9, 40 for 10-16 and
  50 beyond; on Sundays and national holidays 10, 10, 15, 20, 30 and 40. A trip that also uses
  DMRC's lines pays each part apart.
- Station positions are OSM's stop nodes on the Aqua Line routes, paired in order. OSM calls Noida
  Sector 50 "Rainbow Metro Station". The colour is OSM's `colour=aqua`, shown as #007c85 with high
  contrast on. Trains are 4 coaches (Wikipedia), with no coach reserved for women (NMRC, Indian
  Express, 30 Jan 2019).
- The change between Sector 52 (Blue Line) and Noida Sector 51 is the 400 m air-conditioned
  skywalk opened on 28 Aug 2026, five minutes' walk (Times of India, 28 Aug 2026; Curly Tales,
  22 Sep 2026). `fetch_osm_walks.py` draws it along OSM's path.

## headways.py

Builds `data/schedule.json`, the terminal departure times for each line, direction and day type,
from the estimated profile in `config/headways.json`. A key like `LN5:1` is a line's second DMRC
pattern (the Green Line's Kirti Nagar branch). It also prints how many trains the profile keeps
running at once, to check against the real fleet.

```
python3 headways.py
```
