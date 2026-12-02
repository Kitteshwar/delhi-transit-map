// Journeys by the timetable the map runs: the earliest arrival at a station, leaving another at a
// time, by the trains and the changes between lines. A connection scan (Dibbelt and others, 2013):
// every train's hop from one stop to the next, in order of leaving, once. Pure, for the tests.

// DMRC gives no change time between a line and its own branch or extension (Blue at Yamuna Bank,
// Pink at Maujpur), and 0 (none given) at Haiderpur Badli Mor, Majlis Park and Madhuban Chowk: two
// minutes there, marked `guessed`. Two trains of one line at one station need none.
export const BRANCH_CHANGE_S = 120;

// trips: [{line, stops: [station code], at: [[arrive, leave]]}], seconds, the first arrive and the
// last leave null. Every hop of every trip, by when it leaves.
export function connections(trips) {
  const out = [];
  trips.forEach((t, trip) => {
    for (let i = 0; i + 1 < t.stops.length; i++) out.push({ trip, i, from: t.stops[i], to: t.stops[i + 1], dep: t.at[i][1], arr: t.at[i + 1][0] });
  });
  return out.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
}

// The changes from each station and line ("KG LN2") to another, {s, guessed}: DMRC's interchanges
// [{from, to, lines: [a, b], minutes}] both ways, and BRANCH_CHANGE_S between any other two lines at
// a station or where DMRC gives 0.
export function changes(trips, interchanges) {
  const lines = new Map(), out = new Map();
  for (const t of trips) for (const s of t.stops) (lines.get(s) || lines.set(s, new Set()).get(s)).add(t.line);
  const add = (a, b, s, guessed) => { const l = out.get(a) || out.set(a, new Map()).get(a); if (!l.has(b) || l.get(b).s > s) l.set(b, { s, guessed }); };
  for (const x of interchanges.filter(x => x.minutes > 0)) {
    const a = `${x.from} ${x.lines[0]}`, b = `${x.to} ${x.lines[1]}`;
    add(a, b, x.minutes * 60, false); add(b, a, x.minutes * 60, false);
  }
  for (const [s, ls] of lines) for (const a of ls) for (const b of ls) if (a !== b && !out.get(`${s} ${a}`)?.has(`${s} ${b}`)) add(`${s} ${a}`, `${s} ${b}`, BRANCH_CHANGE_S, true);
  return { lines, out };
}

// The earliest way from station `from` at time t0 to station `to`: {arrive, legs}, each leg a ride
// {trip, from, to, i, j (stop indexes in the trip), dep, arr} or a change {from, to (station
// codes), lines: [a, b], dep, arr, guessed}; null when no train gets there that day.
export function fastest(conns, trips, { lines, out }, from, to, t0) {
  if (!lines.has(from) || !lines.has(to)) return null;
  if (from === to) return { arrive: t0, legs: [] };
  const best = new Map(), via = new Map(), boarded = new Map();
  const reach = (node, t, how) => { if (t < (best.get(node) ?? Infinity)) { best.set(node, t); via.set(node, how); return true; } return false; };
  for (const l of lines.get(from)) reach(`${from} ${l}`, t0, null);
  let lo = 0, hi = conns.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (conns[m].dep < t0) lo = m + 1; else hi = m; }
  let arrive = Infinity, end = null;
  for (let n = lo; n < conns.length; n++) {
    const c = conns[n];
    if (c.dep >= arrive) break;
    const line = trips[c.trip].line;
    if (!boarded.has(c.trip)) {
      if ((best.get(`${c.from} ${line}`) ?? Infinity) > c.dep) continue;
      boarded.set(c.trip, n);
    }
    const there = `${c.to} ${line}`;
    if (!reach(there, c.arr, { trip: c.trip, board: boarded.get(c.trip), alight: n })) continue;
    if (c.to === to && c.arr < arrive) { arrive = c.arr; end = there; }
    for (const [node, { s, guessed }] of out.get(there) || []) {
      if (reach(node, c.arr + s, { change: there, s, guessed }) && node.startsWith(`${to} `) && c.arr + s < arrive) { arrive = c.arr + s; end = node; }
    }
  }
  if (!end) return null;
  const legs = [];
  for (let node = end; via.get(node);) {
    const how = via.get(node);
    if (how.change) {
      const [a, la] = how.change.split(' '), [b, lb] = node.split(' ');
      legs.unshift({ from: a, to: b, lines: [la, lb], dep: best.get(how.change), arr: best.get(how.change) + how.s, guessed: how.guessed });
      node = how.change;
    } else {
      const b = conns[how.board], a = conns[how.alight];
      legs.unshift({ trip: how.trip, from: b.from, to: a.to, i: b.i, j: a.i + 1, dep: b.dep, arr: a.arr });
      node = `${b.from} ${trips[how.trip].line}`;
    }
  }
  return { arrive, legs };
}
