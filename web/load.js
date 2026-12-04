// The data the page draws, loaded and assembled: every line, pattern and direction's track, heights,
// trip plan and departures, the turnbacks at the ends, the static scene, the stations and their
// changes of line and street entrances, and what the station cards and fares need. contrast swaps
// in the high-contrast line colours.
import { plan, profile, ringTurns, secs, slice, trainLength } from './motion.js';
import { heights, crossings, viaduct, pierClear, interchangeLink, entranceLink, stationShape, leftOf, splay, ISLAND_G, trackSections, smooth, ringSeam, turnLoop, osmTurn } from './scene.js';
import { lineMark } from './ui.js';
import { network as fareNetwork } from './fare.js';

export const DAYS = ['weekday', 'saturday', 'sunday'];
export const fc = features => ({ type: 'FeatureCollection', features });
// DMRC's names are capitals ("RAJIV CHOWK"): shown as words.
export const words = s => s.toLowerCase().replace(/(^|[\s(\-./])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

export async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

// Each line's colour with at least 4.5:1 contrast on white (DMRC's yellow, pink and grey have under 2:1).
const CONTRAST = { LN1: '#b3191f', LN2: '#8a6a00', LN3: '#1f5fb0', LN4: '#1f5fb0', LN5: '#2e7d32', LN6: '#6a0dcc', LN7: '#b8327f',
  LN7EXTN: '#b8327f', LN8: '#a3009f', LN8EXTN: '#a3009f', LN9: '#545b62', LN10: '#b84a00', LN11: '#004d80', AQUA: '#007c85' };

// One entry per line, pattern and direction (track, heights, trip plan, departures), plus the static scene.
// Every line with a timetable is drawn; schedule key "LN5:1" is LN5's second pattern.
// progress(f) hears the share of the files loaded so far, 0 to 1.
export async function load(contrast, progress = () => {}) {
  let done = 0, total = 10 + 14;  // the ten files below and a track per line, counted exactly once the lines are known
  const got = x => { progress(++done / total); return x; };
  const [schedule, consists, network, entrances, facts, places, turnbacks, fareTables, nmrc, walks] = await Promise.all(
    ['../data/schedule.json', '../config/consists.json', '../data/network.json', '../data/entrances.json', '../data/stations.json', '../data/places.json', '../data/turnbacks.json', '../data/fares.json', '../data/nmrc.json', '../data/walks.json'].map(u => getJson(u).then(got)));
  // Noida Metro's Aqua Line (NMRC's timings, see fetch_nmrc_timetable.py), in DMRC's shapes.
  Object.assign(network.stations, nmrc.stations);
  network.lines.push(...nmrc.lines);
  network.interchanges = [...(network.interchanges || []), ...nmrc.interchanges];
  Object.assign(schedule.lines, nmrc.schedule.lines);
  for (const l of nmrc.lines) if (l.fare_by_stations) fareTables[l.code] = l.fare_by_stations;
  if (contrast) for (const l of network.lines) if (CONTRAST[l.code]) l.color = CONTRAST[l.code];
  const info = Object.fromEntries(network.lines.map(l => [l.code, l]));
  const codes = [...new Set(Object.keys(schedule.lines).map(k => k.split(':')[0]))];
  total = 10 + codes.length;
  const tracks = await Promise.all(codes.map(c => getJson(`../data/track/${c}.geojson`).then(got)));
  // Where two lines cross at the same level one goes over or under the other: found across all tracks at once.
  const allTracks = tracks.flatMap(fc => fc.features.filter(f => f.properties.kind === 'track'));
  const bumps = new Map(crossings(allTracks.map(f => ({ line: f.properties.line, coords: f.geometry.coordinates,
    s: f.properties.s, structure: f.properties.structure }))).map((b, i) => [allTracks[i], b]));
  const dirs = [], scene = [], built = new Map(), spines = [], stations = [], index = {};
  tracks.forEach((lineFc, i) => {
    const code = codes[i], cars = consists.lines[code], color = info[code].color, thirdRail = consists.third_rail.includes(code);
    if (!Number.isInteger(cars) || cars < 1) throw new Error(`config/consists.json: no coach count for ${code}`);
    const stopsOf = (pattern, dir) => lineFc.features
      .filter(f => f.properties.kind === 'stop' && f.properties.pattern === pattern && f.properties.direction === dir)
      .sort((a, b) => a.properties.seq - b.properties.seq);
    // Wikipedia's platform type and depth for a station of this line, where it gives them.
    const fact = st => facts.stations[st.code] || {};
    const island = st => ((fact(st).platforms || {})[code.replace('EXTN', '')] || (fact(st).platforms || {})['*']) === 'island';
    const run = lineFc.features.filter(f => f.properties.kind === 'track' && schedule.lines[f.properties.pattern ? `${code}:${f.properties.pattern}` : code]);
    const partner = t => run.find(o => o.properties.pattern === t.properties.pattern && o.properties.direction !== t.properties.direction);
    const otherAt = (t, st) => {  // the other direction's track at its stop for station st, or null
      const o = partner(t), os = o && stopsOf(t.properties.pattern, o.properties.direction).find(f => f.properties.code === st.code);
      return os ? slice(o.geometry.coordinates, o.properties.s, os.properties.s, os.properties.s)[0] : null;
    };
    for (const t of run) ({ coords: t.geometry.coordinates, s: t.properties.s } = smooth(t.geometry.coordinates, t.properties.s));
    // Island platforms where OSM draws the tracks too close for one: both tracks part round it.
    const shifts = run.map(t => stopsOf(t.properties.pattern, t.properties.direction).map(f => f.properties).filter(island).flatMap(st => {
      const p = otherAt(t, st), lat = p ? leftOf(t.geometry.coordinates, t.properties.s, st.s, p).left : 0, g = Math.abs(lat) / 2;
      if (!p || g >= ISLAND_G || g > 20) return [];  // already far enough apart, or not its pair
      const a = st.platform ? st.platform.s_start : st.s - trainLength(cars) / 2, b = st.platform ? st.platform.s_end : st.s + trainLength(cars) / 2;
      return [{ a, b, by: -Math.sign(lat || 1) * (ISLAND_G - g) }];
    }));
    run.forEach((t, k) => ({ coords: t.geometry.coordinates, s: t.properties.s } = splay(t.geometry.coordinates, t.properties.s, shifts[k])));
    for (const t of run) {
      const { direction: dir, pattern } = t.properties;
      const times = schedule.lines[pattern ? `${code}:${pattern}` : code];
      const coords = t.geometry.coordinates, s = t.properties.s;
      t.properties.color = color;
      const stops = stopsOf(pattern, dir).map(f => f.properties), p = plan(stops, t.properties.hops, t.properties.length_m, cars);
      const H = heights(t.properties.structure, t.properties.length_m, bumps.get(t),
        stops.filter(st => fact(st).depth_m).map(st => ({ s: st.s, d: fact(st).depth_m })));
      const deps = Object.fromEntries(DAYS.map(day => [day, times[day][dir].map(secs)]));
      const trips = Object.fromEntries(DAYS.map(day => [day, times[day][`${dir}_stops`] || null]));  // [first, last] stop per train
      // A ring (first station again at the end) runs continuously: see ringTurns and carPoses.
      const ring = stops[0].code === stops[stops.length - 1].code;
      // Which side the doors open at each station: the platform's, away from the other track for side
      // platforms, towards it for an island (1 left, as on Delhi's left-running lines).
      const doorSide = stops.map(st => ((stationShape(st, coords, s, H, otherAt(t, st)).m > 0) !== island(st) ? -1 : 1));
      dirs.push({
        code, dir, pattern, coords, s, H, cars, color, thirdRail, ladies: !(consists.no_womens_coach || []).includes(code), p, deps, trips, stops, doorSide, lineName: info[code].color_name, delays: new Map(),
        turns: ring ? Object.fromEntries(DAYS.map(day => [day, ringTurns(p, deps[day])])) : null,
        wrap: ring ? ringSeam(coords, s, stops[0].s, stops[stops.length - 1].s - stops[0].s) : null,
      });
      spines.push({ sections: trackSections(coords, s, H, 10), thirdRail });
      if (dir !== 'forward') continue;
      for (const st of stopsOf(pattern, 'forward')) {
        // Once per station and colour: Yamuna Bank is on LN3 and LN4, Maujpur on LN7 and its extension.
        const key = `${color} ${st.properties.code}`;
        if (built.has(key)) continue;
        const shape = Object.assign(stationShape(st.properties, coords, s, H, otherAt(t, st.properties)), { color, island: island(st.properties) });
        built.set(key, shape);
        stations.push(shape);
        // One search entry per station code, with every line through it.
        const entry = (index[st.properties.code] ||= { code: st.properties.code, name: st.properties.name, hi: (network.stations[st.properties.code] || {}).name_hi, osmName: st.properties.osm_name,
          at: st.geometry.coordinates, bearing: shape.bearing, lines: [], of: [], colors: [], marks: [], changes: [], gates: [],
          hours: network.stations[st.properties.code] ? [network.stations[st.properties.code].opening_time, network.stations[st.properties.code].closing_time] : null });
        if (!entry.lines.includes(info[code].color_name)) { entry.lines.push(info[code].color_name); entry.of.push({ name: info[code].color_name, color, mark: lineMark(code) }); }
        if (!entry.colors.includes(color)) { entry.colors.push(color); entry.marks.push(lineMark(code)); }
      }
    }
  });
  // How a train of d turns back past its last stop, onto `to` (the other direction): on OSM's own
  // track where it maps the tail tracks and crossovers (data/turnbacks.json: out past the
  // crossover, a minute to change ends, back over it), else round a standard loop (see turnLoop).
  // d.loopOut.phases: each stretch its front runs, starting t0 seconds after it leaves the platform,
  // at an average of 6 m/s; `time`, when it is done. e.pre: the way into e's first platform, for
  // drawing e's train there when its rear cars are past the end of e's own track.
  const loops = [], CHANGE_ENDS = 60;
  for (const d of dirs) {
    const e = !d.wrap && dirs.find(x => x.code === d.code && x.pattern === d.pattern && x.dir !== d.dir);
    if (!e || d.stops[d.stops.length - 1].code !== e.stops[0].code) continue;
    const keep = trainLength(d.cars) + 40, A = { coords: d.coords, s: d.s, H: d.H, front: d.p.front[d.p.front.length - 1] }, B = { coords: e.coords, s: e.s, H: e.H, front: e.p.front[0] };
    const osm = turnbacks.ends.find(x => x.line === d.code && x.pattern === d.pattern && x.arrive === d.dir);
    // A standard loop in two stretches, to its far side and on round, so a train can wait there for the platform.
    const std = !osm && turnLoop(A, B, keep, keep), t = osm ? osmTurn(A, B, osm.legs, osm.skip || 0, keep, keep) : std && { phases: [{ ...std, sOut: std.sFar }, { ...std, sIn: std.sFar }], pieces: [std.piece] };
    if (!t) continue;
    let clock = 0;
    const phases = t.phases.map((ph, i) => {
      const time = Math.round((ph.sOut - ph.sIn) / 6 + 15), t0 = clock + (i && osm ? CHANGE_ENDS : 0);
      clock = t0 + time;
      return { ...ph, t0, time, run: profile(ph.sOut - ph.sIn, time) };
    });
    d.loopOut = { to: e, phases, time: clock, osm: !!osm };
    const last = phases[phases.length - 1];
    e.pre = { coords: last.coords, s: last.s, H: last.H, off: last.sOut - B.front, until: B.front + keep - 5 };
    for (const piece of t.pieces) {
      loops.push({ ...piece, color: d.color });
      spines.push({ sections: trackSections(piece.coords, piece.s, piece.H, 10), thirdRail: d.thirdRail });
    }
  }
  // OSM's outline of a station building or area, where mapped, for the line's station whose platform
  // middle it holds, else the nearest of that code's.
  const holds = (ring, [x, y]) => ring.reduce((inn, [x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length];
    return (y1 > y) !== (y2 > y) && x < x1 + (y - y1) * (x2 - x1) / (y2 - y1) ? !inn : inn; }, false);
  for (const o of facts.outlines) {
    const mine = stations.filter(st => st.code === o.code), mid = st => st.sections[st.sections.length >> 1];
    const dist = st => { const [x, y] = mid(st), n = o.ring.length - 1;
      return Math.hypot(x - o.ring.slice(0, n).reduce((a, p) => a + p[0], 0) / n, y - o.ring.slice(0, n).reduce((a, p) => a + p[1], 0) / n); };
    const st = mine.find(st => holds(o.ring, mid(st))) || mine.sort((a, b) => dist(a) - dist(b))[0];
    if (st && (!st.outline || holds(o.ring, mid(st)))) st.outline = o.ring;
  }
  // Each direction's platform at each stop: its station's shape and which side of it (see setPassengers).
  for (const d of dirs) d.plat = d.stops.map(st => { const shape = built.get(`${d.color} ${st.code}`);
    return shape && { shape, side: (d.dir === 'forward' ? -1 : 1) * (Math.sign(shape.m) || 1) }; });
  // Piers once every track is known: none where another line passes underneath.
  const clear = pierClear(spines);
  for (const t of [...dirs, ...loops]) scene.push(...viaduct(t.coords, t.s, t.H, clear));
  // Interchanges: DMRC's walking allowance for each change of line, and a sketch of how the platforms
  // join. Dhaula Kuan's is a foot bridge to Durgabai Deshmukh South Campus, a different station, and
  // Sector 52's a skywalk to Noida Sector 51: those follow OSM's way (data/walks.json).
  const links = [], name = code => info[code].color_name;
  for (const x of network.interchanges || []) {
    const [A, B] = [[x.from, x.lines[0]], [x.to, x.lines[1]]].map(([st, line]) => built.get(`${info[line].color} ${st}`));
    const walk = walks.walks.find(w => w.from === x.from && w.to === x.to);
    if (A && B && A !== B) links.push(...interchangeLink(A, B, walk && walk.path));
    const mins = x.minutes ? `${x.minutes} min` : 'no time given', time = walk ? `${walk.length_m} m, ${mins}` : mins;
    const change = x.from === x.to ? `${name(x.lines[0])} and ${name(x.lines[1])}, ${time}`
      : `${name(x.lines[0])} at ${words(A ? A.name : x.from)} and ${name(x.lines[1])} at ${words(B ? B.name : x.to)}, a walk over the foot bridge, ${time}`;
    for (const code of new Set([x.from, x.to])) if (index[code]) index[code].changes.push(change);
  }
  // Street entrances where OSM maps them, each to the nearest of its station's lines' platforms.
  const gap = (st, [lon, lat]) => { const [x, y] = st.sections[st.sections.length >> 1]; return Math.hypot((x - lon) * Math.cos(lat * Math.PI / 180), y - lat); };
  for (const [code, list] of Object.entries(entrances.stations)) {
    const shapes = stations.filter(st => st.code === code);
    for (const st of shapes) st.entered = true;  // the real entrances serve every line there
    if (index[code]) index[code].gates = [...new Set(list.map(e => e.ref).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const { at } of list) {
      if (shapes.length) links.push(...entranceLink(shapes.reduce((a, b) => (gap(b, at) < gap(a, at) ? b : a)), at));
    }
  }
  return { timetable: schedule.status, asOf: network.generated_at, places: places.places, fares: fareNetwork(tracks.flatMap((t, i) => t.features.filter(f => f.properties.kind === 'track')
      .flatMap(f => f.properties.hops.map(h => ({ from: h.from, to: h.to, m: h.track_m, line: codes[i] })))), network.interchanges || []),
    fareTables, stationInfo: network.stations, interchanges: network.interchanges || [], tracks, loops, dirs, scene, spines, stations, links, index: Object.values(index), lines: codes.map(c => info[c]) };
}
