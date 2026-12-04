// Train motion for the scheduled animation: where a train's front is along its track at a given
// time, from DMRC's hop times and the OSM track model. Pure functions, shared by the page and tests.

export const ACCEL = 1.0;  // m/s2, typical metro
export const BRAKE = 1.0;  // m/s2
export const DWELL = 30;   // s at each station (stop, doors open and shut, move off: timed on a phone at RMGL, Dec 2026), taken out of DMRC's hop time (which includes one dwell)
export const CAR_M = 22;   // DMRC car length
export const CARS = 8;     // default coaches per train; the page reads each line's from config/consists.json
export const GAP_M = 1;
export const BOGIE_M = 7.4; // bogie pivots either side of a car's middle
export const trainLength = cars => cars * CAR_M + (cars - 1) * GAP_M;
export const TRAIN_M = trainLength(CARS);

const K = 1 / (2 * ACCEL) + 1 / (2 * BRAKE);

// Accelerate, cruise, brake over `dist` metres in `time` seconds. With too little time it takes the
// fastest run (no cruise) and arrives late. There is no speed cap: DMRC's times are measured runs.
export function profile(dist, time) {
  const disc = time * time - 4 * K * dist;
  const v = disc >= 0 ? (time - Math.sqrt(disc)) / (2 * K) : Math.sqrt(dist / K);
  return { dist, v, ta: v / ACCEL, tc: (dist - K * v * v) / v, tb: v / BRAKE };
}

// Metres covered t seconds into a run; dist once it has stopped.
export function along(p, t) {
  if (t <= 0) return 0;
  if (t < p.ta) return 0.5 * ACCEL * t * t;
  const sa = 0.5 * ACCEL * p.ta * p.ta;
  if (t < p.ta + p.tc) return sa + p.v * (t - p.ta);
  const tr = Math.min(t - p.ta - p.tc, p.tb);
  return Math.min(sa + p.v * p.tc + p.v * tr - 0.5 * BRAKE * tr * tr, p.dist);
}

// A trip plan for one direction: where the front stops at each station and one run per hop.
// stops and hops are the track GeoJSON's stop properties (in seq order) and its track's hops.
export function plan(stops, hops, length, cars = CARS) {
  if (hops.length !== stops.length - 1 || hops.some((h, i) => h.from !== stops[i].code || h.to !== stops[i + 1].code)) {
    throw new Error('hops do not join the stops in order');
  }
  // The stop node is mid-platform: the front stops at the platform's far end, or half a train on.
  const front = stops.map(st => Math.min(st.platform ? st.platform.s_end : st.s + trainLength(cars) / 2, length));
  const legs = [];
  let start = 0;
  hops.forEach((h, i) => {
    const dist = front[i + 1] - front[i];
    if (!(dist > 0) || !(h.seconds > DWELL)) throw new Error(`bad hop ${h.from}->${h.to}`);
    legs.push({ start, run: profile(dist, h.seconds - DWELL) });
    start += h.seconds;
  });
  return { front, legs, total: start };
}

// Front position tau seconds after the train leaves its first station; null when it is not on the
// line. It shows at the first platform one dwell before leaving and at the last one dwell after,
// unless told when it is shown from and until.
export function trainFront(p, tau, from = -DWELL, until = p.total + DWELL) {
  if (tau < from || tau > until) return null;
  if (tau <= 0) return p.front[0];
  let i = 0;
  while (i < p.legs.length - 1 && p.legs[i + 1].start <= tau) i++;
  return p.front[i] + along(p.legs[i].run, tau - p.legs[i].start);
}

// Which stop the train stands at tau seconds after leaving its first station, and how far open its
// doors are (0 shut, 1 open): they slide open over DOOR_S seconds starting a second after it stops,
// and are shut again two seconds before it leaves. null while it runs. from and until as trainFront.
export const DOOR_S = 2;
export function doorsAt(p, tau, from = -DWELL, until = p.total + DWELL) {
  for (let i = 0; i <= p.legs.length; i++) {
    const prev = p.legs[i - 1], arrive = prev ? prev.start + prev.run.ta + prev.run.tc + prev.run.tb : from;
    const leave = i < p.legs.length ? p.legs[i].start : until;
    if (tau < arrive) return null;
    if (tau <= leave) return { stop: i, open: Math.max(0, Math.min(1, (tau - arrive - 1) / DOOR_S, (leave - 2 - tau) / DOOR_S)) };
  }
  return null;
}

// The next n trains to leave stop i (not the last) at or after time t: {k, at} with k the departure's
// index and `at` when it leaves, from departures (seconds), late(k), seconds a live correction runs
// departure k late, and calls(k), whether train k leaves stop i at all.
export function nextDepartures(p, departures, i, t, n = 3, late = () => 0, calls = () => true) {
  return departures.map((d, k) => ({ k, at: d + late(k) + p.legs[i].start }))
    .filter(x => x.at >= t && calls(x.k)).sort((a, b) => a.at - b.at).slice(0, n);
}

// For a train that leaves stop s first and reaches stop e last (stop indexes of plan p), the from and
// until that trainFront and doorsAt take: shown a dwell before it leaves s, gone a dwell after it
// reaches e, as at the ends of the line.
export function tripSpan(p, s, e) {
  return [s ? p.legs[s].start - DWELL : -DWELL, e < p.legs.length ? p.legs[e].start : p.total + DWELL];
}

// How many trains run at each `step` seconds from `from` to `to`, each train shown from a to b
// ([a, b] in spans): the shape of the day for the time slider.
export function countRunning(spans, from, to, step) {
  const n = Math.floor((to - from) / step) + 1, diff = new Array(n + 1).fill(0);
  for (const [a, b] of spans) {
    const i = Math.max(0, Math.ceil((a - from) / step)), j = Math.min(n - 1, Math.floor((b - from) / step));
    if (i <= j) { diff[i]++; diff[j + 1]--; }
  }
  let run = 0;
  return diff.slice(0, n).map(x => (run += x));
}

// On a ring, the train back at its first station after a lap takes the next departure from there,
// waiting in between, if it leaves before the train behind comes round; otherwise it leaves
// service there. Per departure: how long after it its train stays on the line (`stay`), and whether
// a train already waiting takes it (`held`), so that no second train turns up for it.
export function ringTurns(p, departures) {
  const stay = departures.map(() => p.total + DWELL), held = departures.map(() => false);
  let j = 0;
  departures.forEach((d, k) => {
    const back = d + p.total, behind = k + 1 < departures.length ? departures[k + 1] + p.total : Infinity;
    while (j < departures.length && departures[j] < back) j++;
    if (j < departures.length && departures[j] < behind) {
      held[j] = true;
      stay[k] = departures[j] - d;
      j++;
    }
  });
  return { stay, held };
}


function point(coords, s, d) {
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= d) lo = mid; else hi = mid;
  }
  const f = s[hi] > s[lo] ? Math.min(Math.max((d - s[lo]) / (s[hi] - s[lo]), 0), 1) : 0;
  return [[coords[lo][0] + f * (coords[hi][0] - coords[lo][0]), coords[lo][1] + f * (coords[hi][1] - coords[lo][1])], lo];
}

// The track between distances a < b, in travel order, as [lon, lat] pairs.
export function slice(coords, s, a, b) {
  const [pa, ia] = point(coords, s, a);
  const [pb, ib] = point(coords, s, b);
  return [pa, ...coords.slice(ia + 1, ib + 1), pb];
}

// A clock time as the page shows it ("05:00" to "01:00") in seconds of the service day, where after
// midnight is the night after; null if it is not one, or outside the timetable's 05:00 to 01:00.
export function clockSecs(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const s = (+m[1] < 4 ? 24 + +m[1] : +m[1]) * 3600 + +m[2] * 60;
  return s >= 18000 && s <= 90000 ? s : null;
}
export function secs(hms) {
  const [h, m, x = 0] = hms.split(':').map(Number);
  return h * 3600 + m * 60 + x;
}
// How dark it is in Delhi at t seconds after midnight IST on `date` (0 day, 1 night), with half an
// hour of dusk and dawn either side of sunset and sunrise: those given in `sun` ([rise, set] in
// seconds), else worked out from the sun's declination that day.
export function nightAt(t, date = new Date(), sun = null) {
  const day = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000);
  const dec = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + day) / 365), lat = 28.6 * Math.PI / 180;
  const half = Math.acos(-Math.tan(lat) * Math.tan(dec)) / Math.PI * 12 * 3600;  // half the day, seconds
  const noon = 12 * 3600 + 22 * 60;  // solar noon in IST: Delhi is 5.3 degrees west of IST's meridian
  const x = ((t % 86400) + 86400) % 86400, [rise, set] = sun || [noon - half, noon + half], dusk = 1800;
  const light = Math.min(Math.max((x - rise + dusk) / (2 * dusk), 0), 1) * Math.min(Math.max((set + dusk - x) / (2 * dusk), 0), 1);
  return 1 - light;
}

// Which departure each arriving train turns back to work, at the station where its trip ends: the
// earliest one not yet taken that leaves at least `least` seconds after it arrives and within
// `most`, taken in order of arrival. Times in seconds; per arrival, the departure's index or null
// (it goes out of service).
export function turnbacks(arrive, leave, least = 120, most = 1200) {
  const order = leave.map((t, j) => j).sort((a, b) => leave[a] - leave[b]), taken = new Set(), out = arrive.map(() => null);
  for (const k of arrive.map((t, k) => k).sort((a, b) => arrive[a] - arrive[b])) {
    const j = order.find(j => !taken.has(j) && leave[j] >= arrive[k] + least && leave[j] <= arrive[k] + most);
    if (j !== undefined) { taken.add(j); out[k] = j; }
  }
  return out;
}

// When each train turning back at one end starts each stretch of its turn (seconds of the day), so
// that none runs onto a spot another still stands on: the stops between stretches (a tail track to
// change ends on, the far side of a loop) and, last, the platform it leaves from. trains, in turn:
// {left: when it leaves the platform it came in to, by: when it is due at the one it leaves from,
// before: when the train ahead leaves that one}; legs: each stretch's {time, stay: its least stand
// before it}; next, when the next train comes in to its platform. gap: seconds from one train leaving
// a spot to the next reaching it. A train that cannot keep the gap and be on time keeps to time; one
// that would still stand at its platform when the next comes in goes out of service instead (null).
export function turnTimes(trains, legs, gap = 30) {
  const rest = legs.map((_, i) => legs.slice(i).reduce((n, l, j) => n + l.time + (j ? l.stay : 0), 0));  // stretch i's start to the platform
  let ahead = null;
  return trains.map(({ left, by, before, next = Infinity }) => {
    const starts = [];
    let end = left;
    legs.forEach((leg, i) => {
      const clear = i < legs.length - 1 ? (ahead ? ahead[i + 1] : -Infinity) : before;
      const t = Math.max(end + leg.stay, Math.min(clear + gap - leg.time, by - rest[i]));
      starts.push(t);
      end = t + leg.time;
    });
    if (starts[0] > next - gap) return null;
    return (ahead = starts);
  });
}

// Passengers arriving at one platform each second at time of day t: busiest in the 08-10 and 17-20
// peaks. A guess at the shape of the day, not DMRC's counts.
const RATE = [[18000, 0.01], [27000, 0.12], [36000, 0.12], [43200, 0.05], [61200, 0.05], [64800, 0.12], [72000, 0.12], [79200, 0.03], [90000, 0]];
export function arrivals(t) {
  for (let i = 1; i < RATE.length; i++) {
    const [t0, r0] = RATE[i - 1], [t1, r1] = RATE[i];
    if (t <= t1) return t < t0 ? r0 : r0 + (r1 - r0) * (t - t0) / (t1 - t0);
  }
  return 0;
}

// How many wait on a platform at t: those arrived since the last train left (`since`, its time), up to
// `most`; while a train stands there (`left`, seconds before it leaves), they board through the dwell.
export function waiting(t, since, left = null, most = 60) {
  const gathered = at => Math.min(most, Math.max(0, Math.round(arrivals(at) * (at - since))));
  if (left === null) return gathered(t);
  const arrived = t - (DWELL - left), boarded = Math.min(Math.max((DWELL - left - 2) / (DWELL - 6), 0), 1);
  return Math.round(gathered(arrived) * (1 - boarded));
}
