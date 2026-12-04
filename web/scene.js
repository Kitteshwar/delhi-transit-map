// 3D scene for the map: rail height along each track, and footprints of cars, viaduct and stations
// as GeoJSON polygons carrying base and top heights, for MapLibre fill-extrusion layers. Pure functions.
import { slice, CAR_M, GAP_M, TRAIN_M, CARS, BOGIE_M } from './motion.js';

export const DECK_M = 12;   // rail height on a viaduct; DMRC viaducts carry the track roughly 10-15 m up
export const RAMP_M = 400;  // slope length between levels: 12 m up to a viaduct is a 3% grade
export const DEPTH_M = 16;  // rail depth in tunnel; Delhi's underground sections run about 12-20 m down
export const CAR_W = 3.2;   // DMRC broad-gauge car width
export const STEP = 10;     // metres between height samples, and the length of one viaduct piece
export const LEVEL_M = 10;  // how far a line rises over (or dips under) another it crosses at its own level
const CROSS_M = 250;        // the raised (or lowered) stretch either side of the crossing, before the ramps
const M_PER_DEG = 6371008.8 * Math.PI / 180;

// Rail height above the street (negative in tunnel) every STEP metres along a track, from its structure runs
// ([s_start, s_end, 'tunnel' | 'elevated' | 'at_grade']), and whether each sample is in tunnel.
// bumps: {s, dz} from crossings(), where the track rises over or dips under another line. depths:
// {s, d} for a station in tunnel whose rail is d metres down: the track runs at that depth through
// it and DEPTH_ZONE_M either side, so the slope to the usual depth starts past the platform.
const DEPTH_ZONE_M = 350;
export function heights(structure, length, bumps = [], depths = []) {
  const n = Math.floor(length / STEP) + 1, raw = new Float64Array(n), tunnel = new Array(n);
  let r = 0;
  for (let i = 0; i < n; i++) {
    while (r < structure.length - 1 && structure[r][1] < i * STEP) r++;
    const kind = structure.length ? structure[r][2] : 'at_grade';
    raw[i] = kind === 'elevated' ? DECK_M : kind === 'tunnel' ? -DEPTH_M : 0;
    if (kind === 'tunnel') for (const p of depths) if (Math.abs(i * STEP - p.s) <= DEPTH_ZONE_M) raw[i] = Math.min(raw[i], -p.d);
    tunnel[i] = kind === 'tunnel';
    let up = 0, down = 0;  // one rise and one dip at most: each direction of a crossing line is a bump
    for (const b of bumps) if (Math.abs(i * STEP - b.s) <= CROSS_M) { up = Math.max(up, b.dz); down = Math.min(down, b.dz); }
    raw[i] += up + down;
  }
  // A moving average over RAMP_M turns each change of level into a straight slope.
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + raw[i];
  const w = Math.round(RAMP_M / STEP / 2), h = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - w), hi = Math.min(n, i + w + 1);
    h[i] = (pre[hi] - pre[lo]) / (hi - lo);
  }
  return { h, tunnel };
}

export function heightAt(H, s) {
  const x = Math.min(Math.max(s / STEP, 0), H.h.length - 1), i = Math.floor(x), j = Math.min(i + 1, H.h.length - 1);
  return H.h[i] + (x - i) * (H.h[j] - H.h[i]);
}

// Where tracks ({line, coords, s, structure}) of different lines cross at the same level, both on
// viaducts or both in tunnel, which one goes over: the one OSM's layer tag (4th structure field)
// puts higher; on a tie the later line (higher DMRC number), which rises over on a viaduct and dips
// under in tunnel, as Delhi's newer lines were built across its older ones. Returns, per track, the
// places it rises (dz = LEVEL_M) or dips (-LEVEL_M), as heights() takes them. A grid of 200 m
// cells keeps it to segments that could meet.
export function crossings(tracks) {
  const kx = M_PER_DEG * Math.cos(28.6 * Math.PI / 180), CELL = 200;
  const pts = tracks.map(t => t.coords.map(([lon, lat]) => [lon * kx, lat * M_PER_DEG]));
  const family = code => code.replace('EXTN', '').replace(/^LN4$/, 'LN3');  // a branch meets its own line by design
  const runAt = (st, d) => st.find(([a, b]) => a <= d && d <= b) || st[st.length - 1];
  const grid = new Map();
  pts.forEach((P, t) => P.slice(1).forEach((q, i) => {
    const p = P[i], [x0, x1, y0, y1] = [p[0], q[0], p[1], q[1]].map(v => Math.floor(v / CELL));
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      const key = `${x},${y}`;
      (grid.get(key) || grid.set(key, []).get(key)).push([t, i]);
    }
  }));
  const bumps = tracks.map(() => []), seen = new Set();
  for (const list of grid.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const [t1, i] = list[a], [t2, j] = list[b], key = `${t1},${i},${t2},${j}`;
    if (family(tracks[t1].line) === family(tracks[t2].line) || seen.has(key)) continue;
    seen.add(key);
    const [p1, p2, p3, p4] = [pts[t1][i], pts[t1][i + 1], pts[t2][j], pts[t2][j + 1]];
    const den = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
    if (!den) continue;
    const u = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / den;
    const v = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / den;
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const s1 = tracks[t1].s[i] + u * (tracks[t1].s[i + 1] - tracks[t1].s[i]), s2 = tracks[t2].s[j] + v * (tracks[t2].s[j + 1] - tracks[t2].s[j]);
    const r1 = runAt(tracks[t1].structure, s1), r2 = runAt(tracks[t2].structure, s2);
    if (r1[2] !== r2[2] || r1[2] === 'at_grade') continue;  // already at different levels
    const over = r1[2] === 'elevated', l1 = r1[3] || 0, l2 = r2[3] || 0;
    const firstMoves = l1 !== l2 ? (over ? l1 > l2 : l1 < l2) : parseInt(tracks[t1].line.slice(2), 10) > parseInt(tracks[t2].line.slice(2), 10);
    bumps[firstMoves ? t1 : t2].push({ s: firstMoves ? s1 : s2, dz: over ? LEVEL_M : -LEVEL_M });
  }
  return bumps;
}

export const inTunnel = (H, s) => H.tunnel[Math.min(Math.max(Math.round(s / STEP), 0), H.tunnel.length - 1)];

// The track with each corner between OSM's straight pieces rounded into a curve, so cars and rails
// follow it instead of cutting the corner (OSM draws curves as straight pieces, median 56 m on the
// Yellow Line, and a car across a corner put its wheels up to 2.2 m off the track). Each corner is a
// quadratic Bezier no tighter than `radius` metres would make it and taking at most 45% of either
// piece, sampled finely enough to stay within `tol` metres of it. Distances keep OSM's measure, so
// stops, platforms and structure runs still line up.
export function smooth(coords, s, radius = 600, tol = 0.02) {
  const kx = M_PER_DEG * Math.cos(coords[0][1] * Math.PI / 180);
  const P = coords.map(([lon, lat]) => [lon * kx, lat * M_PER_DEG]);
  const out = [coords[0]], outS = [s[0]];
  for (let i = 1; i + 1 < P.length; i++) {
    const [a, v, b] = [P[i - 1], P[i], P[i + 1]];
    const l1 = Math.hypot(v[0] - a[0], v[1] - a[1]), l2 = Math.hypot(b[0] - v[0], b[1] - v[1]);
    const cos = l1 && l2 ? ((v[0] - a[0]) * (b[0] - v[0]) + (v[1] - a[1]) * (b[1] - v[1])) / (l1 * l2) : 1;
    const turn = Math.acos(Math.max(-1, Math.min(1, cos)));
    const t = Math.min(radius * Math.tan(turn / 2), 0.45 * l1, 0.45 * l2);
    if (!(t > 0.01)) { out.push(coords[i]); outS.push(s[i]); continue; }
    const r = t / Math.tan(turn / 2), n = Math.min(64, Math.max(2, Math.ceil(2 * t / Math.sqrt(8 * r * tol))));
    const A = [0, 1].map(j => v[j] + (a[j] - v[j]) * t / l1), B = [0, 1].map(j => v[j] + (b[j] - v[j]) * t / l2);
    const sa = s[i] - t * (s[i] - s[i - 1]) / l1, sb = s[i] + t * (s[i + 1] - s[i]) / l2;
    for (let k = 0; k <= n; k++) {
      const f = k / n, p = [0, 1].map(j => (1 - f) ** 2 * A[j] + 2 * f * (1 - f) * v[j] + f * f * B[j]);
      out.push([p[0] / kx, p[1] / M_PER_DEG]);
      outS.push(sa + f * (sb - sa));
    }
  }
  out.push(coords[coords.length - 1]);
  outS.push(s[s.length - 1]);
  return { coords: out, s: outS };
}

// Polygon ring around a line ([lon, lat] pairs): the line moved `shift` metres to its left and
// widened `half` metres each side. null for a line of one point.
export function ribbon(line, half, shift = 0) {
  const pts = line.filter((p, i) => i === 0 || p[0] !== line[i - 1][0] || p[1] !== line[i - 1][1]);
  if (pts.length < 2) return null;
  const kx = M_PER_DEG * Math.cos(pts[0][1] * Math.PI / 180);
  const left = [], right = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * M_PER_DEG, n = Math.hypot(dx, dy);
    const at = d => [p[0] - dy / n * d / kx, p[1] + dx / n * d / M_PER_DEG];
    left.push(at(shift + half));
    right.push(at(shift - half));
  });
  return [...left, ...right.reverse(), left[0]];
}

const box = (ring, base, top, props) =>
  ring && { type: 'Feature', properties: { base, top, ...props }, geometry: { type: 'Polygon', coordinates: [ring] } };

// Where each car of a `cars`-coach train whose front is at s=front sits: the track under its rear
// and front bogie pivots ([lon, lat]) and the rail heights there. Hung between its bogies, a car's
// wheels stay on the rails and its ends overhang the outside of a curve, as a real car's do. Cars
// that would hang off the start of the track are left out, so a train cut there has no rear cab.
// On a ring, wrap (a ringSeam) draws the track as one loop: a car before the seam is drawn a lap
// on, and one past the seam's second pass a lap back.
export function carPoses(coords, s, front, H, cars = CARS, wrap = null) {
  const poses = [];
  for (let j = 0; j < cars; j++) {
    let mid = front - j * (CAR_M + GAP_M) - CAR_M / 2;
    if (wrap && mid < wrap.at) mid += wrap.by;
    else if (wrap && mid > wrap.at + wrap.by) mid -= wrap.by;
    if (mid - CAR_M / 2 < 0) continue;
    const a = mid - BOGIE_M, b = mid + BOGIE_M;
    poses.push({ rear: slice(coords, s, a, a)[0], front: slice(coords, s, b, b)[0], zRear: heightAt(H, a), zFront: heightAt(H, b),
                 car: j, cars, lead: j === 0, last: j === cars - 1, s: mid, roll: lean(coords, s, a, b),
                 ...(j === 0 && heightAt(H, b) < -2 && { beam: beamAhead(coords, s, mid + CAR_M / 2 + 0.2, slice(coords, s, a, a)[0], slice(coords, s, b, b)[0]) }) });
  }
  return poses;
}

// A point on a bend: u metres along an arc of curvature k (1/m, positive to the left) that starts at
// `start` heading `heading` radians, and `side` metres to its left. The headlamp pool's vertex shader
// in train3d.js does the same sums (BEND_GLSL), so keep the two alike.
export function arcPoint([x, y], heading, k, u, side = 0) {
  const along = Math.abs(k) < 1e-6 ? u : Math.sin(k * u) / k, off = Math.abs(k) < 1e-6 ? 0 : 2 * Math.sin(k * u / 2) ** 2 / k, t = heading + k * u;
  return [x + Math.cos(heading) * along - Math.sin(heading) * off - side * Math.sin(t), y + Math.sin(heading) * along + Math.cos(heading) * off + side * Math.cos(t)];
}

// In tunnel, where the lead car's headlamps light the track: the track ahead of the car's front (front,
// a distance on s) as one bend, the longest up to 30 m that stays within 0.6 m of the rails, so the
// pool follows a curve and stops short of a sharp corner. rear and fore: the car's bogie pivots
// ([lon, lat]). Returns [where the bend starts across the car (m, to its left, from the line between
// its bogies), its heading from the car's (radians, to the left), its curvature, its length as a
// share of the 30 m], for arcPoint in the car's own frame.
export function beamAhead(coords, s, front, rear, fore) {
  const kx = M_PER_DEG * Math.cos(fore[1] * Math.PI / 180), xy = ([lon, lat]) => [(lon - fore[0]) * kx, (lat - fore[1]) * M_PER_DEG];
  const at = d => xy(slice(coords, s, d, d)[0]), r = xy(rear), car = Math.atan2(-r[1], -r[0]), p = at(front);
  const q0 = at(front - 2), q1 = at(front + 2), h = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  let k = 0, L = 30;
  for (; L > 5; L -= 5) {  // the circle through the end of the stretch, leaving the front along the track
    const e = at(front + L);
    k = 2 * wrap(Math.atan2(e[1] - p[1], e[0] - p[0]) - h) / L;
    let off = 0;
    for (let d = 2.5; d < L; d += 2.5) { const a = arcPoint(p, h, k, d), m = at(front + d); off = Math.max(off, Math.hypot(a[0] - m[0], a[1] - m[1])); }
    if (off <= 0.6) break;
  }
  if (L === 5) { const e = at(front + 5); k = 2 * wrap(Math.atan2(e[1] - p[1], e[0] - p[0]) - h) / 5; }
  const mid = [r[0] / 2, r[1] / 2], dx = p[0] - mid[0], dy = p[1] - mid[1];
  return [-Math.sin(car) * dx + Math.cos(car) * dy, wrap(h - car), k, L / 30];
}

// How far a car between a and b leans into the curve there, radians about its length (negative: to
// its left): the track's cant, 4.3 degrees (DMRC's 125 mm on broad gauge) on a 400 m curve and
// less on gentler ones, none on the straight.
const CANT = 0.075;
export function lean(coords, s, a, b) {
  const heading = d => { const [p, q] = [slice(coords, s, d - 2, d - 2)[0], slice(coords, s, d + 2, d + 2)[0]];
    return Math.atan2((q[1] - p[1]) * M_PER_DEG, (q[0] - p[0]) * M_PER_DEG * Math.cos(p[1] * Math.PI / 180)); };
  let turn = heading(b) - heading(a);
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  return -Math.max(-CANT, Math.min(CANT, turn / (b - a) * 400 * CANT));
}

// Where a ring's track meets itself. OSM draws a ring as one route from its first station round to
// that station again, often on another platform track there (16-18 m apart at Maujpur), the two
// tracks joining beyond it. Returns the distance `at` within 600 m of the first stop where the
// track is closest to where it passes again `by` metres on, near `lap` (last stop minus first).
export function ringSeam(coords, s, first, lap) {
  const kx = M_PER_DEG * Math.cos(coords[0][1] * Math.PI / 180);
  const xy = d => { const [lon, lat] = slice(coords, s, d, d)[0]; return [lon * kx, lat * M_PER_DEG]; };
  let best = { gap: Infinity, at: first, by: lap };
  for (let a = Math.max(first - 600, 0); a <= first + 600; a += 5) {
    const p = xy(a);
    for (let b = a + lap - 100; b <= Math.min(a + lap + 100, s[s.length - 1]); b += 1) {
      const q = xy(b), gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best.gap) best = { gap, at: a, by: b - a };
    }
  }
  return best;
}

// Viaduct piers under one track wherever the rail is raised, every 30 m, where clear(at, top) (see
// pierClear) lets one stand. Where it does not, because another line passes underneath, a portal
// frame straddles that line: a leg each side, on the nearest clear ground across the track within
// PORTAL_M, and a beam between them under the deck. A line crossing square on has no clear ground
// across (it runs that way), so the deck just spans it to the next pier. The deck is drawn by the
// three.js layer, which slopes it smoothly: extrusions are flat, so a deck built from them steps.
const PORTAL_M = 25;
export function viaduct(coords, s, H, clear = () => true) {
  const out = [], L = s[s.length - 1];
  for (let a = 0; a + 1.5 <= L; a += 30) {
    const h = heightAt(H, a + 0.75), top = h - 1.2, piece = slice(coords, s, a, a + 1.5);
    if (top < 0.5) continue;  // deck underside at the street: no pier
    if (clear(slice(coords, s, a + 0.75, a + 0.75)[0], top)) { out.push(box(ribbon(piece, 0.9), 0, top, { part: 'pier' })); continue; }
    const across = off => ribbon(piece, 0.01, off).slice(0, 1)[0];  // a point off metres to the track's left
    const leg = side => { for (let o = 1; o <= PORTAL_M; o += 0.5) if (clear(across(side * o), top)) return side * o; return null; };
    const left = leg(1), right = leg(-1);
    if (left === null || right === null) continue;
    out.push(box(ribbon(piece, 0.9, left), 0, top, { part: 'pier' }), box(ribbon(piece, 0.9, right), 0, top, { part: 'pier' }),
             box(ribbon(piece, (left - right) / 2 + 0.9, (left + right) / 2), top - 1.4, top, { part: 'pier' }));
  }
  return out.filter(Boolean);
}

// For viaduct(): whether a pier at `at` ([lon, lat]) standing up to `top` metres misses every track
// in spines ({sections: trackSections list}) that passes within CLEAR_M of it in plan, above the
// street and below its top: where one line rises over another, its piers would come up through the
// lower line's deck. Real crossings span the lower line with a longer beam or a portal frame.
const CLEAR_M = 4.5;  // deck half-width 2.4 m, pier half-width 0.9 m, and a margin
export function pierClear(spines) {
  const kx = M_PER_DEG * Math.cos(28.6 * Math.PI / 180), CELL = 50, grid = new Map();
  const xy = ([lon, lat]) => [lon * kx, lat * M_PER_DEG], cell = v => Math.floor(v / CELL);
  for (const { sections } of spines) for (let i = 0; i + 1 < sections.length; i++) {
    const [a, b] = [sections[i], sections[i + 1]];
    if (Math.max(a.z, b.z) < -0.5) continue;  // in tunnel, under the piers' footings
    const seg = [xy(a.at), xy(b.at), a.z, b.z], [p, q] = seg;
    for (let x = cell(Math.min(p[0], q[0]) - CLEAR_M); x <= cell(Math.max(p[0], q[0]) + CLEAR_M); x++) {
      for (let y = cell(Math.min(p[1], q[1]) - CLEAR_M); y <= cell(Math.max(p[1], q[1]) + CLEAR_M); y++) {
        const key = `${x},${y}`;
        (grid.get(key) || grid.set(key, []).get(key)).push(seg);
      }
    }
  }
  return (at, top) => {
    const p = xy(at);
    for (const [a, b, za, zb] of grid.get(`${cell(p[0])},${cell(p[1])}`) || []) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const f = L2 ? Math.min(Math.max(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2, 0), 1) : 0;
      const z = za + f * (zb - za);
      if (z > -0.5 && z < top - 0.5 && Math.hypot(a[0] + f * dx - p[0], a[1] + f * dy - p[1]) < CLEAR_M) return false;
    }
    return true;
  };
}

// Points every `step` metres from one end of the track to the other, with the rail height at each:
// the spine that rails, deck, bed and tunnel are swept along.
export function trackSections(coords, s, H, step) {
  const L = s[s.length - 1], n = Math.ceil(L / step), out = [];
  for (let i = 0; i <= n; i++) {
    const d = Math.min(i * step, L);
    out.push({ at: slice(coords, s, d, d)[0], z: heightAt(H, d) });
  }
  return out;
}

// The layout of a station across both tracks, built round the forward-direction stop, for the
// three.js layer to draw: `sections`, points ([lon, lat]) every 10 m along the forward track over
// the platform; `m`, metres left of that track to the middle between the two tracks; `g`, half
// the distance between them (at least 2.3 m); `h`, the rail height; `under`, in tunnel. rev is the
// other direction's stop node [lon, lat], or null. Side platforms, as at most DMRC stations.
// The track's direction at distance d (unit [east, north]) and how far point p ([lon, lat]) is to its
// left there, in metres (negative: to its right).
export function leftOf(coords, s, d, p) {
  const L = s[s.length - 1], around = slice(coords, s, Math.max(d - 5, 0), Math.min(d + 5, L));
  const a = around[0], b = around[around.length - 1], kx = M_PER_DEG * Math.cos(a[1] * Math.PI / 180);
  const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * M_PER_DEG, n = Math.hypot(dx, dy) || 1;
  return { dir: [dx / n, dy / n], left: p ? ((p[0] - a[0]) * kx * -dy + (p[1] - a[1]) * M_PER_DEG * dx) / n : 0 };
}

// The track with stretches moved sideways: shifts [{a, b, by}] move it `by` metres to its left (negative:
// right) from a to b, easing in and out over SPLAY_M either side, resampled every 10 m there. Where OSM
// draws the two tracks of an island platform station 4-6 m apart, too close for the platform, each is
// moved out to ISLAND_G from the middle. Distances keep their measure, so stops still line up.
export const ISLAND_G = 5.7;  // half the gap between the tracks: an 8 m platform, 1.7 m from each track's centre
const SPLAY_M = 150;
export function splay(coords, s, shifts) {
  if (!shifts.length) return { coords, s };
  const L = s[s.length - 1], ease = x => x * x * (3 - 2 * x);
  const off = d => shifts.reduce((o, { a, b, by }) => o + by * (d >= a && d <= b ? 1 : d < a ? ease(Math.max(0, 1 - (a - d) / SPLAY_M)) : ease(Math.max(0, 1 - (d - b) / SPLAY_M))), 0);
  const near = d => shifts.some(({ a, b }) => d >= a - SPLAY_M && d <= b + SPLAY_M);
  const ds = new Set(s.filter(d => !near(d)));
  for (const { a, b } of shifts) for (let d = Math.max(a - SPLAY_M, 0); d <= Math.min(b + SPLAY_M, L); d += 10) ds.add(d);
  const out = [...ds].sort((x, y) => x - y);
  return {
    s: out,
    coords: out.map(d => {
      const [p] = slice(coords, s, d, d), o = off(d);
      if (!o) return p;
      const { dir } = leftOf(coords, s, d, null), kx = M_PER_DEG * Math.cos(p[1] * Math.PI / 180);
      return [p[0] - dir[1] * o / kx, p[1] + dir[0] * o / M_PER_DEG];
    }),
  };
}

export function stationShape(stop, coords, s, H, rev) {
  const L = s[s.length - 1];
  const from = Math.max(stop.platform ? stop.platform.s_start : stop.s - TRAIN_M / 2, 0);
  const to = Math.min(stop.platform ? stop.platform.s_end : stop.s + TRAIN_M / 2, L);
  // How far the other track is to the left of this one (negative: to the right).
  const { dir: [dx, dy], left: lat } = leftOf(coords, s, stop.s, rev);
  const sections = [];
  for (let d = from; d < to; d += 10) sections.push(slice(coords, s, d, d)[0]);
  sections.push(slice(coords, s, to, to)[0]);
  return { code: stop.code, name: stop.name, bearing: Math.atan2(dx, dy) * 180 / Math.PI, sections,
           m: lat / 2, g: Math.max(Math.abs(lat) / 2, 2.3), h: heightAt(H, stop.s), under: inTunnel(H, stop.s) };
}

// How the platforms of two lines at an interchange (stationShape objects) join, in outline: stacked
// one over the other (centres under STACK_M apart) by a lift tower between their levels; otherwise
// by a walkway at the lower concourse when both are raised (a foot bridge), at the upper one when
// both are in tunnel, else along the street, with a lift tower at each end from its platform to
// it. Each tower stands beside its station on the side facing the other, clear of the tracks and
// concourse. Pieces {from, to: [lon, lat], z0, z1} in metres above the street; a tower's from and
// to are one point. A sketch, not a survey, but for a walk between two stations where OSM maps the
// way (path, [lon, lat] from A's end to B's, from data/walks.json): the walkway follows it.
export const STACK_M = 40;
export const LIFT_OUT_M = 7.5;  // tower centre past the station's half-gap: clear of its 5.5 m wide concourse
// A station's mid-platform point on its forward track, the unit vectors along and to the left of it
// (metres east, north), and helpers: `at(d)`, the point d metres to the left; `centre`, midway
// between the tracks.
function frame(st) {
  const mid = st.sections[st.sections.length >> 1], b = st.bearing * Math.PI / 180, kx = M_PER_DEG * Math.cos(mid[1] * Math.PI / 180);
  const left = [-Math.cos(b), Math.sin(b)], along = [Math.sin(b), Math.cos(b)];
  const to = (u, v) => [mid[0] + (u * along[0] + v * left[0]) / kx, mid[1] + (u * along[1] + v * left[1]) / M_PER_DEG];
  return { kx, mid, left, along, to, at: d => to(0, d), centre: to(0, st.m) };
}
export function interchangeLink(A, B, path = null) {
  const fa = frame(A), fb = frame(B);
  // The point beside st's station on the side towards `to`.
  const beside = (st, f, to) => {
    const side = (to[0] - f.centre[0]) * f.kx * f.left[0] + (to[1] - f.centre[1]) * M_PER_DEG * f.left[1] < 0 ? -1 : 1;
    return f.at(st.m + side * (st.g + LIFT_OUT_M));
  };
  const lift = (at, z0, z1) => ({ from: at, to: at, z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
  const apart = Math.hypot((fb.centre[0] - fa.centre[0]) * fa.kx, (fb.centre[1] - fa.centre[1]) * M_PER_DEG);
  if (apart < STACK_M) return [lift(beside(A, fa, fb.at(B.m + B.g + LIFT_OUT_M)), A.h, B.h)];
  const a = beside(A, fa, path ? path[0] : fb.centre), b = beside(B, fb, path ? path[path.length - 1] : fa.centre);
  const hall = st => st.under ? st.h + 6 : st.h > 10 ? st.h - 6.8 : 0;  // as train3d.js stationGeometry draws them
  const level = !A.under && !B.under ? Math.min(hall(A), hall(B)) : A.under && B.under ? Math.max(hall(A), hall(B)) : 0;
  const way = [a, ...(path || []), b];
  return [lift(a, A.h, level), ...way.slice(1).map((to, i) => ({ from: way[i], to, z0: level, z1: level })), lift(b, B.h, level)];
}

// How a street entrance (OSM's railway=subway_entrance, [lon, lat]) reaches its station (a
// stationShape), as interchangeLink pieces. Underground: a glass pavilion over a stair shaft down to
// a passage that runs to the side of the station hall. Raised over a concourse: an escalator up to
// it at 30 degrees, then a foot bridge to its side. Otherwise a covered way along the street. An
// entrance inside the hall's footprint goes straight up or down. Sizes as stationGeometry draws them.
export function entranceLink(st, at) {
  const f = frame(st), e = [(at[0] - f.mid[0]) * f.kx, (at[1] - f.mid[1]) * M_PER_DEG];
  const u = e[0] * f.along[0] + e[1] * f.along[1], v = e[0] * f.left[0] + e[1] * f.left[1];
  const half = 10 * (st.sections.length - 1) * (st.under ? 0.5 : 0.3), wide = st.g + 5.5;  // the hall
  const inside = Math.abs(u) <= half && Math.abs(v - st.m) <= wide;
  const [tu, tv] = inside ? [u, v] : [Math.max(-half, Math.min(half, u)), st.m + (v < st.m ? -wide : wide)];
  const d = Math.hypot(tu - u, tv - v), way = (a, b, z) => (d > 1 ? [{ from: a, to: b, z0: z, z1: z }] : []);
  const shaft = (z0, z1) => ({ from: at, to: at, z0, z1 });
  if (st.under) return [shaft(st.h + 2.5, 0), ...way(at, f.to(tu, tv), st.h + 2.5)];
  const floor = st.h > 10 ? st.h - 6.8 : 0;
  if (!floor) return way(at, f.to(tu, tv), 0);
  const run = Math.min(d, floor * Math.sqrt(3)), k = d ? run / d : 0, top = f.to(u + (tu - u) * k, v + (tv - v) * k);
  if (run <= 1) return [shaft(0, floor)];
  return [{ from: at, to: top, z0: 0, z1: floor }, ...(d - run > 1 ? [{ from: top, to: f.to(tu, tv), z0: floor, z1: floor }] : [])];
}

// A turning loop at a line's end, so a train that arrives on one track runs round onto the other
// instead of jumping across: past the end of both tracks, a balloon of LOOP_R metres radius that
// the two tracks lead into, as at a tram or metro terminus with a loop. a and b ({coords, s, H,
// front}) are the arriving track, with its train's front at its last stop, and the departing one,
// with its first stop's front; keepA and keepB, how much of each to take in (enough for a whole
// train behind each front). Returns the whole way round, {coords, s, H, sIn, sOut} with sIn and
// sOut the two fronts on it, and `piece`, the new track alone (from a's end to b's start) to draw;
// or null when the tracks end more than MAX_GAP apart (they are not a pair there).
export const LOOP_R = 60;
const LOOP_OUT = 25, LOOP_D = 110, MAX_GAP = 60, LOOP_STEP = 5;
export function turnLoop(a, b, keepA, keepB) {
  const aEnd = a.s[a.s.length - 1], o = a.coords[a.coords.length - 1], kx = M_PER_DEG * Math.cos(o[1] * Math.PI / 180);
  const xy = ([lon, lat]) => [(lon - o[0]) * kx, (lat - o[1]) * M_PER_DEG], ll = ([x, y]) => [o[0] + x / kx, o[1] + y / M_PER_DEG];
  const unit = ([x, y]) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; }, dot = (p, q) => p[0] * q[0] + p[1] * q[1];
  const add = (p, q, k = 1) => [p[0] + k * q[0], p[1] + k * q[1]];
  const a1 = [0, 0], b0 = xy(b.coords[0]);
  if (Math.hypot(...b0) > MAX_GAP) return null;
  const h = unit(add(a1, xy(slice(a.coords, a.s, aEnd - 20, aEnd - 20)[0]), -1));  // a's way out at its end
  const hb = unit(add(xy(slice(b.coords, b.s, 20, 20)[0]), b0, -1));                  // b's way in, reversed below
  const u = unit(add(h, hb, -1)), n = [-u[1], u[0]];
  // Both tracks carried on to one line LOOP_OUT past the further end, then into the balloon.
  const reach = Math.max(dot(a1, u), dot(b0, u)) + LOOP_OUT;
  const PA = add(a1, u, reach - dot(a1, u)), PB = add(b0, u, reach - dot(b0, u)), M = add(PA, add(PB, PA, -1), 0.5), C = add(M, u, LOOP_D);
  const sideA = Math.sign(dot(add(PA, M, -1), n)) || 1, sideB = -sideA;
  const touch = (P, side) => {  // where the leg from P meets the circle, on P's side
    const w = add(P, C, -1), at = Math.atan2(w[1], w[0]), al = Math.acos(LOOP_R / Math.hypot(...w));
    return [at + al, at - al].find(t => Math.sign(dot([Math.cos(t), Math.sin(t)], n)) === side);
  };
  const tA = touch(PA, sideA), tB = touch(PB, sideB), on = t => add(C, [Math.cos(t), Math.sin(t)], LOOP_R);
  const ccw = dot([-Math.sin(tA), Math.cos(tA)], add(on(tA), PA, -1)) > 0, tau = 2 * Math.PI;
  const sweep = ccw ? ((tB - tA) % tau + tau) % tau : -(((tA - tB) % tau + tau) % tau);
  const line = (p, q) => { const L = Math.hypot(...add(q, p, -1)), k = Math.max(1, Math.ceil(L / LOOP_STEP)); return Array.from({ length: k }, (_, i) => add(p, add(q, p, -1), (i + 1) / k)); };
  const k = Math.ceil(Math.abs(sweep) * LOOP_R / LOOP_STEP), arc = Array.from({ length: k }, (_, i) => on(tA + sweep * (i + 1) / k));
  const mid = [a1, ...line(a1, PA), ...line(PA, on(tA)), ...arc, ...line(on(tB), PB), ...line(PB, b0)];
  const midS = mid.reduce((acc, p, i) => (i ? [...acc, acc[i - 1] + Math.hypot(...add(p, mid[i - 1], -1))] : [0]), []);
  // The whole way round: a's last stretch (its own distances), the new piece, b's first stretch.
  const startA = Math.max(0, a.front - keepA), partA = slice(a.coords, a.s, startA, aEnd), lenA = aEnd - startA;
  const partB = slice(b.coords, b.s, 0, Math.min(b.front + keepB, b.s[b.s.length - 1])), offB = lenA + midS[midS.length - 1];
  const sA = [0], sB = [0];
  for (let i = 1; i < partA.length; i++) sA.push(sA[i - 1] + Math.hypot(...add(xy(partA[i]), xy(partA[i - 1]), -1)));
  for (let i = 1; i < partB.length; i++) sB.push(sB[i - 1] + Math.hypot(...add(xy(partB[i]), xy(partB[i - 1]), -1)));
  const fitA = lenA / (sA[sA.length - 1] || 1), fitB = Math.min(b.front + keepB, b.s[b.s.length - 1]) / (sB[sB.length - 1] || 1);
  const coords = [...partA, ...mid.slice(1).map(ll), ...partB.slice(1)];
  const s = [...sA.map(v => v * fitA), ...midS.slice(1).map(v => lenA + v), ...sB.slice(1).map(v => offB + v * fitB)];
  const zA = heightAt(a.H, aEnd), zB = heightAt(b.H, 0), deep = inTunnel(a.H, aEnd) || inTunnel(b.H, 0);
  const sample = (L, at) => { const H = { h: [], tunnel: [] }; for (let d = 0; d <= L + STEP; d += STEP) { const [z, t] = at(Math.min(d, L)); H.h.push(z); H.tunnel.push(t); } return H; };
  const across = d => [zA + (zB - zA) * d / midS[midS.length - 1], deep];
  const H = sample(s[s.length - 1], d => (d <= lenA ? [heightAt(a.H, startA + d), inTunnel(a.H, startA + d)]
    : d >= offB ? [heightAt(b.H, d - offB), inTunnel(b.H, d - offB)] : across(d - lenA)));
  return { coords, s, H, sIn: a.front - startA, sOut: offB + b.front, sFar: lenA + midS[midS.length - 1] / 2,
           piece: { coords: mid.map(ll), s: midS, H: sample(midS[midS.length - 1], across) } };
}

// A turn on OSM's own track (fetch_osm_turnbacks.py): out from the arriving front along legs[0] to
// where the train stops to change ends, then back along legs[1] (its first `skip` metres retrace the
// end of legs[0]) to the departing front. a and b as turnLoop. Each leg is eased onto the route's
// track over its first (or last) BLEND metres, where OSM's way and the route lie a few metres apart.
// Returns {phases: [{coords, s, H, sIn, sOut}], pieces: [{coords, s, H}]}: the way the train's
// front runs in each phase, and the new track to draw.
const BLEND = 60;
export function osmTurn(a, b, legs, skip, keepA, keepB) {
  const o = legs[0][0], kx = M_PER_DEG * Math.cos(o[1] * Math.PI / 180);
  const xy = ([lon, lat]) => [(lon - o[0]) * kx, (lat - o[1]) * M_PER_DEG], ll = ([x, y]) => [o[0] + x / kx, o[1] + y / M_PER_DEG];
  const lengths = pts => pts.reduce((acc, p, i) => (i ? [...acc, acc[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])] : [0]), []);
  const dense = P => P.flatMap((p, i) => {  // a point every 5 m at most, so the easing below is smooth
    if (!i) return [p];
    const q = P[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 5));
    return Array.from({ length: n }, (_, k) => [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n]);
  });
  const ease = (pts, to, fromEnd, over) => {  // move the leg's start (or end) onto `to`, fading out over `over` metres
    const P = dense(pts.map(xy)), d = lengths(P), L = d[d.length - 1], at = fromEnd ? P[P.length - 1] : P[0], T = xy(to);
    return P.map((p, i) => { const f = Math.max(0, 1 - (fromEnd ? L - d[i] : d[i]) / over); return [p[0] + (T[0] - at[0]) * f, p[1] + (T[1] - at[1]) * f]; });
  };
  const sample = (L, at) => { const H = { h: [], tunnel: [] }; for (let d = 0; d <= L + STEP; d += STEP) { const [z, t] = at(Math.min(d, L)); H.h.push(z); H.tunnel.push(t); } return H; };
  const aEnd = slice(a.coords, a.s, a.front, a.front)[0], bEnd = slice(b.coords, b.s, b.front, b.front)[0];
  const outLen = lengths(legs[0].map(xy)).at(-1);
  const out = ease(legs[0], aEnd, false, Math.min(BLEND, Math.max(outLen - skip, 5)));
  const back = legs.length > 1 ? ease(legs[1], bEnd, true, BLEND) : null;
  const zA = heightAt(a.H, a.front), zB = heightAt(b.H, b.front), deep = inTunnel(a.H, a.front) || inTunnel(b.H, b.front);
  // The route's track behind the arriving front, and on past the departing front.
  const startA = Math.max(0, a.front - keepA), head = slice(a.coords, a.s, startA, a.front).map(xy);
  const tail = slice(b.coords, b.s, b.front, Math.min(b.front + keepB, b.s[b.s.length - 1])).map(xy);
  const way = (pts, z) => { const s = lengths(pts); return { coords: pts.map(ll), s, H: sample(s.at(-1), z) }; };
  const lenHead = lengths(head).at(-1);
  const zOut = d => (d <= lenHead ? [heightAt(a.H, startA + d), inTunnel(a.H, startA + d)] : [zA, deep]);
  if (!back) {  // round a loop: the one leg goes from front to front
    const loop = ease(out.map(ll), bEnd, true, BLEND), P = [...head, ...loop.slice(1), ...tail.slice(1)], end = lenHead + lengths(loop).at(-1);
    const turn = way(P, d => (d <= lenHead ? zOut(d) : d >= end ? [heightAt(b.H, b.front + d - end), inTunnel(b.H, b.front + d - end)] : [zA + (zB - zA) * (d - lenHead) / (end - lenHead), deep]));
    return { phases: [{ ...turn, sIn: lenHead, sOut: end }], pieces: [way(loop, d => [zA + (zB - zA) * d / (end - lenHead), deep])] };
  }
  const first = way([...head, ...out.slice(1)], zOut);
  const backLen = lengths(back).at(-1);
  const zBack = d => (d <= backLen ? [zA + (zB - zA) * Math.max(0, d - skip) / Math.max(backLen - skip, 1), deep] : [heightAt(b.H, b.front + d - backLen), inTunnel(b.H, b.front + d - backLen)]);
  const second = way([...back, ...tail.slice(1)], zBack);
  // The track to draw: all of the way out, and the way back after the stretch it retraces.
  const backS = lengths(back), rest = back.filter((p, i) => backS[i] >= skip - 0.5);  // from the joint, where it leaves the way out
  return { phases: [{ ...first, sIn: lenHead, sOut: first.s.at(-1) }, { ...second, sIn: skip, sOut: backLen }],
           pieces: [way(out, () => [zA, deep]), way(rest, d => [zA + (zB - zA) * d / Math.max(lengths(rest).at(-1), 1), deep])] };
}
