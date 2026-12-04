// Offline tests for web/scene.js. Run: node --test tests/test_scene.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { heights, crossings, LEVEL_M, heightAt, inTunnel, ribbon, carPoses, trackSections, viaduct, pierClear, interchangeLink, entranceLink, splay, lean, leftOf, ISLAND_G, STACK_M, LIFT_OUT_M, stationShape, smooth, ringSeam, DECK_M, DEPTH_M, RAMP_M, STEP, CAR_W, turnLoop, LOOP_R, osmTurn, beamAhead, arcPoint } from '../web/scene.js';
import { CAR_M, GAP_M, BOGIE_M, TRAIN_M, plan, slice } from '../web/motion.js';

const M = 6371008.8 * Math.PI / 180, KX = M * Math.cos(28.6 * Math.PI / 180);
const at = (east, north = 0) => [77.3 + east / KX, 28.6 + north / M];
const TRACK = Array.from({ length: 31 }, (_, i) => at(i * 100)), S = TRACK.map((_, i) => i * 100);  // 3 km due east
const north = ring => ring.map(p => (p[1] - 28.6) * M);
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const RAISED = heights([[0, 3000, 'elevated']], 3000);

test('where two lines cross at one level, the one OSM layers higher goes over, a tie to the later line', () => {
  const ns = (code, kind, layer) => ({ line: code, coords: [at(1000, -500), at(1000, 500)], s: [0, 1000], structure: [[0, 1000, kind, layer]] });
  const ew = (code, kind, layer) => ({ line: code, coords: [at(0), at(2000)], s: [0, 2000], structure: [[0, 2000, kind, layer]] });
  const dz = b => b.map(x => [Math.round(x.s), x.dz]);
  assert.deepEqual(crossings([ew('LN2', 'elevated', 3), ns('LN11', 'elevated', 2)]).map(dz), [[[1000, LEVEL_M]], []]);  // Yellow over Rapid Metro
  assert.deepEqual(crossings([ew('LN3', 'elevated', 1), ns('LN7', 'elevated', 1)]).map(dz), [[], [[500, LEVEL_M]]]);  // tie: Pink over Blue
  assert.deepEqual(crossings([ew('LN2', 'tunnel', -1), ns('LN8', 'tunnel', -1)]).map(dz), [[], [[500, -LEVEL_M]]]);  // tie: Magenta under Yellow
  assert.deepEqual(crossings([ew('LN1', 'elevated', 1), ns('LN2', 'tunnel', -1)]).map(dz), [[], []]);  // different levels already
  assert.deepEqual(crossings([ew('LN7', 'elevated', 1), ns('LN7EXTN', 'elevated', 1)]).map(dz), [[], []]);  // a line and its branch
  const H = heights([[0, 2000, 'elevated', 3]], 2000, [{ s: 1000, dz: LEVEL_M }, { s: 1004, dz: LEVEL_M }]);
  near(heightAt(H, 1000), DECK_M + LEVEL_M, 1e-9);  // both directions of the other line: one rise, not two
  near(heightAt(H, 200), DECK_M, 1e-9);
  for (let s = 400; s < 1000; s += 10) assert.ok(heightAt(H, s + 10) >= heightAt(H, s));  // a ramp up to it
});

test('rail height slopes between street and viaduct over RAMP_M', () => {
  const H = heights([[0, 1000, 'at_grade'], [1000, 3000, 'elevated']], 3000);
  assert.equal(heightAt(H, 1000 - RAMP_M / 2 - STEP), 0);
  assert.equal(heightAt(H, 1000 + RAMP_M / 2 + STEP), DECK_M);
  near(heightAt(H, 1000), DECK_M / 2, 0.6);
  for (let s = 800; s < 1200; s += 5) assert.ok(heightAt(H, s + 5) >= heightAt(H, s));
  assert.equal(heightAt(RAISED, 0), DECK_M);  // an elevated terminus stays up
  const T = heights([[0, 500, 'tunnel'], [500, 1000, 'at_grade']], 1000);
  assert.equal(inTunnel(T, 100), true);
  assert.equal(heightAt(T, 0), -DEPTH_M);
  assert.equal(inTunnel(T, 800), false);
});

test('a ribbon is the line widened, and shifted to its left', () => {
  const ys = north(ribbon(TRACK.slice(0, 2), 2));
  near(Math.min(...ys), -2, 1e-6); near(Math.max(...ys), 2, 1e-6);
  const shifted = north(ribbon(TRACK.slice(0, 2), 1, 5));  // travelling east, left is north
  near(Math.min(...shifted), 4, 1e-6); near(Math.max(...shifted), 6, 1e-6);
  assert.equal(ribbon([at(0), at(0)], 1), null);
});

test('a train is 8 cars on the rail, front and last marked, none cut short', () => {
  const east = p => (p[0] - 77.3) * KX;
  const cars = carPoses(TRACK, S, 1000, RAISED);
  assert.equal(cars.length, 8);
  assert.deepEqual(cars.map(c => [c.lead, c.last]), [[true, false], ...Array(6).fill([false, false]), [false, true]]);
  assert.deepEqual(cars.map(c => c.car), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.ok(cars.every(c => c.cars === 8));
  for (const c of cars) {
    near(east(c.front) - east(c.rear), 2 * BOGIE_M, 1e-6);  // placed by its bogie pivots
    assert.equal(c.zRear, DECK_M); assert.equal(c.zFront, DECK_M);
  }
  near(east(cars[0].front), 1000 - CAR_M / 2 + BOGIE_M, 1e-6);
  const short = carPoses(TRACK, S, 60, RAISED);  // only 60 m of track behind the front
  assert.equal(short.length, 2);
  assert.ok(!short[1].last);  // the real last car is off the track, so no rear cab is drawn
  const six = carPoses(TRACK, S, 1000, RAISED, 6);
  assert.deepEqual(six.map(c => [c.car, c.last]), [[0, false], [1, false], [2, false], [3, false], [4, false], [5, true]]);
  // A ring whose track meets itself at 100 m and 2100 m: a car before 100 m is drawn a lap on, one
  // past 2100 m a lap back.
  const ring = carPoses(TRACK, S, 130, RAISED, 3, { at: 100, by: 2000 });
  assert.equal(ring.length, 3);
  near(east(ring[0].front), 130 - CAR_M / 2 + BOGIE_M, 1e-6);
  near(east(ring[1].front), 130 - 1.5 * CAR_M - GAP_M + BOGIE_M + 2000, 1e-6);
  near(east(carPoses(TRACK, S, 2150, RAISED, 1, { at: 100, by: 2000 })[0].front), 150 - CAR_M / 2 + BOGIE_M, 1e-6);
  const T = heights([[0, 3000, 'tunnel']], 3000);
  assert.ok(carPoses(TRACK, S, 1000, T).every(c => c.zRear === -DEPTH_M && c.zFront === -DEPTH_M));
});

test('ringSeam finds where a loop of track passes the same place again', () => {
  // A square loop 400 m round, drawn as a route that starts 20 m along one side and goes round 1.5 times.
  const sq = [at(0), at(100), at(100, 100), at(0, 100)];
  const loop = [at(20), ...[1, 2, 3, 0, 1, 2].map(i => sq[i])], d = [0, 80, 180, 280, 380, 480, 580];
  const seam = ringSeam(loop, d, 50, 400);
  assert.ok(seam.gap < 0.5, `${seam.gap}`);
  near(seam.by, 400, 1);
});

test('smooth rounds a corner into a curve and keeps distances as they were', () => {
  const corner = [at(0), at(100), at(100, 100)], s = [0, 100, 200];
  const { coords, s: s2 } = smooth(corner, s);
  assert.ok(coords.length > 10);
  assert.deepEqual([coords[0], coords.at(-1)], [corner[0], corner[2]]);
  assert.deepEqual([s2[0], s2.at(-1)], [0, 200]);
  for (let i = 1; i < s2.length; i++) assert.ok(s2[i] > s2[i - 1]);
  // The corner is cut 45 m each side (the most allowed); the curve passes inside the corner point.
  const mid = slice(coords, s2, 100, 100)[0], north2 = p => (p[1] - 28.6) * M;
  const off = Math.hypot((mid[0] - 77.3) * KX - 100, north2(mid));
  assert.ok(off > 5 && off < 20, `${off}`);
  assert.deepEqual(smooth([at(0), at(50), at(100)], [0, 50, 100]).coords.length, 3);  // straight: unchanged
});

test('track sections run end to end at rail height', () => {
  const east = p => (p[0] - 77.3) * KX;
  const H = heights([[0, 1500, 'tunnel'], [1500, 3000, 'elevated']], 3000);
  const spine = trackSections(TRACK, S, H, 7);  // 3000 m is not a whole number of steps
  assert.equal(spine.length, Math.ceil(3000 / 7) + 1);
  near(east(spine[0].at), 0, 1e-6); near(east(spine[spine.length - 1].at), 3000, 1e-6);
  assert.equal(spine[0].z, -DEPTH_M);
  assert.equal(spine[spine.length - 1].z, DECK_M);
});

test('viaduct only where the rail is raised, with piers down to the street', () => {
  const H = heights([[0, 1000, 'at_grade'], [1000, 3000, 'elevated']], 3000);
  const parts = viaduct(TRACK, S, H);
  const east = f => (f.geometry.coordinates[0][0][0] - 77.3) * KX;
  assert.ok(parts.length > 0 && parts.every(f => east(f) > 1000 - RAMP_M / 2 - STEP));
  assert.ok(parts.every(f => f.properties.part === 'pier'));  // the deck is drawn by the three.js layer
  const piers = parts;
  assert.ok(piers.length > 50 && piers.every(f => f.properties.base === 0 && f.properties.top > 0));
});

test('no pier where another line passes under the viaduct, one where a line runs alongside at its level', () => {
  const H = heights([[0, 3000, 'elevated']], 3000), mid = 1500.75;
  const across = (z, east = 1500.75) => ({ sections: [-50, 50].map(n => ({ at: at(east, n), z })) });  // a line running north
  const pierAt = spines => viaduct(TRACK, S, H, pierClear(spines)).some(f => Math.abs((f.geometry.coordinates[0][0][0] - 77.3) * KX - 1500) < 2);
  assert.ok(pierAt([]));
  assert.ok(!pierAt([across(0)]), 'over a line at street level');
  assert.ok(!pierAt([across(DECK_M - LEVEL_M / 2)]), 'over a lower viaduct');
  assert.ok(pierAt([across(-DEPTH_M)]), 'over a tunnel');
  assert.ok(pierAt([across(0, mid + 20)]), '20 m from the crossing');
  const beside = { sections: [0, 3000].map(e => ({ at: at(e, 4.5), z: DECK_M })) };  // the other direction's track
  assert.ok(pierAt([beside]));  // A lower viaduct running the same way, right underneath: a portal frame, legs clear of it either side.
  const under = { sections: [1300, 1700].map(e => ({ at: at(e, 0), z: DECK_M - LEVEL_M })) };
  const here = viaduct(TRACK, S, H, pierClear([under])).filter(f => Math.abs((f.geometry.coordinates[0][0][0] - 77.3) * KX - 1500) < 2);
  const northOf = f => f.geometry.coordinates[0].map(p => (p[1] - 28.6) * M);
  assert.equal(here.length, 3);
  const [l, r, beam] = here;
  const centre = f => (Math.min(...northOf(f)) + Math.max(...northOf(f))) / 2;  // a leg's middle, 4.5 m clear as pierClear asks
  assert.ok(centre(l) >= 4.5 - 1e-6 && centre(r) <= -4.5 + 1e-6 && centre(l) < 6 && centre(r) > -6, 'legs just clear of the lower deck');
  assert.ok(beam.properties.base > DECK_M - LEVEL_M && beam.properties.top === l.properties.top);
  assert.ok(Math.max(...northOf(beam)) >= Math.max(...northOf(l)) - 1e-6 && Math.min(...northOf(beam)) <= Math.min(...northOf(r)) + 1e-6);
});

test('interchanges: stacked platforms by a lift tower, others by a walkway at a concourse or the street', () => {
  const shape = (east, h, under = false, north = 0) =>
    ({ sections: [at(east - 50, north), at(east, north), at(east + 50, north)], bearing: 90, m: 2.5, g: 2.5, h, under });
  const northOf = p => (p[1] - 28.6) * M;
  const stacked = interchangeLink(shape(0, 12), shape(STACK_M / 2, -16, true));
  assert.equal(stacked.length, 1);
  assert.deepEqual([stacked[0].z0, stacked[0].z1], [-16, 12]);
  near(northOf(stacked[0].from), 2.5 + 2.5 + LIFT_OUT_M, 1e-6);  // beside the station, clear of tracks and concourse
  const bridge = interchangeLink(shape(0, 12), shape(300, 22));
  assert.deepEqual(bridge.map(p => [p.z0, p.z1]), [[12 - 6.8, 12], [12 - 6.8, 12 - 6.8], [12 - 6.8, 22]]);
  const south = interchangeLink(shape(0, 12), shape(0, 22, false, -300));  // towers on the sides facing each other
  near(northOf(south[0].from), 2.5 - 2.5 - LIFT_OUT_M, 1e-6);
  near(northOf(south[2].from), -300 + 2.5 + 2.5 + LIFT_OUT_M, 1e-6);
  assert.equal(interchangeLink(shape(0, -16, true), shape(300, -25, true))[1].z0, -10);
  assert.equal(interchangeLink(shape(0, 12), shape(300, -16, true))[1].z0, 0);
  // Along OSM's way between two stations: tower, to the way's start, along it, from its end, tower.
  const path = [at(40, 30), at(150, 60), at(260, 30)];
  const walk = interchangeLink(shape(0, 12), shape(300, 22), path);
  assert.equal(walk.length, 2 + path.length + 1);
  assert.deepEqual(walk.slice(1, -1).map(p => p.to).slice(0, -1), path);
  assert.ok(walk.slice(1, -1).every(p => p.z0 === 12 - 6.8 && p.z1 === 12 - 6.8));
  assert.ok(northOf(walk[0].from) > 0 && northOf(walk[walk.length - 1].from) > 0);  // towers on the sides the way leaves from
});

test('entrances: underground a shaft and a passage to the hall side, raised an escalator to the concourse, low a covered way', () => {
  const shape = (h, under = false) => ({ sections: Array.from({ length: 19 }, (_, i) => at(1910 + 10 * i)), bearing: 90, m: 2.5, g: 2.5, h, under });
  const en = at(2000, 60), northOf = p => (p[1] - 28.6) * M, eastOf = p => (p[0] - 77.3) * KX;
  const [shaft, passage] = entranceLink(shape(-16, true), en);
  assert.deepEqual([shaft.from, shaft.to, shaft.z0, shaft.z1], [en, en, -13.5, 0]);
  near(northOf(passage.to), 2.5 + 2.5 + 5.5, 1e-6); near(eastOf(passage.to), 2000, 1e-6);  // straight to the hall's side
  const [up, bridge] = entranceLink(shape(12), en);
  assert.deepEqual([up.z0, up.z1, bridge.z0, bridge.z1], [0, 12 - 6.8, 12 - 6.8, 12 - 6.8]);
  near(northOf(up.to), 60 - 5.2 * Math.sqrt(3), 1e-6);  // a 30 degree escalator
  near(northOf(bridge.to), 10.5, 1e-6);
  const past = entranceLink(shape(12), at(2200, -30))[1];  // beyond the hall's end: to its corner on the near side
  near(eastOf(past.to), 2000 + 54, 1e-6); near(northOf(past.to), 2.5 - 8, 1e-6);
  assert.deepEqual(entranceLink(shape(12), at(2000, 4)).map(p => [p.z0, p.z1]), [[0, 12 - 6.8]]);  // under the concourse: straight up
  const low = entranceLink(shape(6), en);
  assert.deepEqual(low.map(p => [p.z0, p.z1]), [[0, 0]]);
});

test('a published depth holds through the station, then the track slopes back to the usual depth', () => {
  const H = heights([[0, 3000, 'tunnel']], 3000, [], [{ s: 1500, d: 29 }]);
  near(heightAt(H, 1500), -29, 1e-9); near(heightAt(H, 1400), -29, 1e-9); near(heightAt(H, 1600), -29, 1e-9);
  near(heightAt(H, 500), -DEPTH_M, 1e-9);
  near(heightAt(heights([[0, 3000, 'elevated']], 3000, [], [{ s: 1500, d: 29 }]), 1500), DECK_M, 1e-9);  // only in tunnel
});

test('splay moves a stretch of track sideways, easing in and out, and keeps distances', () => {
  const { coords, s } = splay(TRACK, S, [{ a: 1400, b: 1600, by: -3 }]);
  const off = d => leftOf(TRACK, S, d, slice(coords, s, d, d)[0]).left;
  near(off(1500), -3, 1e-6); near(off(1400), -3, 1e-6); near(off(1100), 0, 1e-6); near(off(2000), 0, 1e-6);
  assert.ok(off(1300) < -0.5 && off(1300) > -2.5, 'half way through the ease');
  for (let i = 1; i < s.length; i++) assert.ok(s[i] > s[i - 1]);
  assert.equal(s[s.length - 1], 3000);
  assert.deepEqual(splay(TRACK, S, []), { coords: TRACK, s: S });
  assert.ok(ISLAND_G - 1.7 >= 4, 'an island platform of at least 8 m');
});

test('a car leans into a curve, up to 4.3 degrees, and not at all on the straight', () => {
  near(lean(TRACK, S, 1000, 1015), 0, 1e-9);
  // A quarter circle of 200 m radius to the left (anticlockwise), as [lon, lat] every degree.
  const arc = Array.from({ length: 91 }, (_, i) => at(200 * Math.sin(i * Math.PI / 180), 200 - 200 * Math.cos(i * Math.PI / 180)));
  const arcS = arc.map((_, i) => 200 * i * Math.PI / 180);
  near(lean(arc, arcS, 100, 115), -0.075, 1e-6);  // left: its left side down, the cant's full 0.075 rad
  const right = arc.map(([x, y]) => [x, 2 * 28.6 - y]);
  near(lean(right, arcS, 100, 115), 0.075, 1e-6);
  const wide = Array.from({ length: 91 }, (_, i) => at(800 * Math.sin(i * Math.PI / 360), 800 - 800 * Math.cos(i * Math.PI / 360)));
  near(lean(wide, wide.map((_, i) => 800 * i * Math.PI / 360), 100, 115), -0.075 * 400 / 800, 5e-3);  // half on an 800 m curve (drawn in 7 m pieces)
});

test('station layout: along the platform, between both tracks, at rail height or underground', () => {
  const east = p => (p[0] - 77.3) * KX;
  const stop = { code: 'X', name: 'X', s: 2000, platform: null };
  const shape = stationShape(stop, TRACK, S, RAISED, at(2000, 5));  // other track 5 m to the north (left)
  near(shape.m, 2.5, 1e-6); near(shape.g, 2.5, 1e-6); near(shape.bearing, 90, 1e-6);
  assert.equal(shape.h, DECK_M); assert.equal(shape.under, false);
  const along = shape.sections.map(east);  // no mapped platform: a train length centred on the stop
  near(along[0], 2000 - TRAIN_M / 2, 1e-6); near(along.at(-1), 2000 + TRAIN_M / 2, 1e-6);
  for (let i = 1; i < along.length; i++) assert.ok(along[i] > along[i - 1] && along[i] - along[i - 1] <= 10 + 1e-6);
  const under = stationShape(stop, TRACK, S, heights([[0, 3000, 'tunnel']], 3000), null);
  assert.equal(under.under, true); assert.equal(under.h, -DEPTH_M); near(under.m, 0, 1e-9); near(under.g, 2.3, 1e-9);
});

test('real data for every line: a trip plan per track, every station built, trains on the rail', () => {
  const schedule = JSON.parse(readFileSync(new URL('../data/schedule.json', import.meta.url)));
  Object.assign(schedule.lines, JSON.parse(readFileSync(new URL('../data/nmrc.json', import.meta.url))).schedule.lines);  // as the page adds it
  const consists = JSON.parse(readFileSync(new URL('../config/consists.json', import.meta.url)));
  const files = readdirSync(new URL('../data/track/', import.meta.url)).filter(f => f.endsWith('.geojson'));
  assert.equal(files.length, 14);
  for (const file of files) {
    const fc = JSON.parse(readFileSync(new URL(`../data/track/${file}`, import.meta.url)));
    for (const t of fc.features.filter(f => f.properties.kind === 'track')) {
      const { s, length_m, structure, direction, pattern, line } = t.properties;
      const H = heights(structure, length_m);
      const stops = fc.features.filter(f => f.properties.kind === 'stop' && f.properties.direction === direction && f.properties.pattern === pattern);
      assert.ok(schedule.lines[pattern ? `${line}:${pattern}` : line], `${line}:${pattern} has a timetable`);
      plan(stops.map(f => f.properties).sort((a, b) => a.seq - b.seq), t.properties.hops, length_m, consists.lines[line]);
      for (const st of stops) {
        assert.ok(stationShape(st.properties, t.geometry.coordinates, s, H, null).sections.length >= 2, st.properties.code);
        for (const c of carPoses(t.geometry.coordinates, s, st.properties.s, H)) {
          assert.ok(c.zRear >= -DEPTH_M && c.zFront <= DECK_M);
        }
      }
      const elevated = structure.filter(r => r[2] === 'elevated').reduce((m, [x, y]) => m + y - x, 0);
      assert.ok(viaduct(t.geometry.coordinates, s, H).length >= elevated / 40, `${line} piers`);  // one every 30 m, less the ramps
    }
  }
});

test('a turning loop joins the end of the arriving track to the start of the departing one', () => {
  // Two tracks 4 m apart running north 2 km; the arriving one (east) ends at the north end, the
  // departing one (west) starts there and runs south, both 12 m up.
  const M = 111195, k = M * Math.cos(28.6 * Math.PI / 180), north = (x, y) => [77 + x / k, 28.6 + y / M];
  const line = (pts) => ({ coords: pts, s: pts.map((p, i) => i * 1000) });
  const flat = L => ({ h: Array(Math.floor(L / STEP) + 2).fill(12), tunnel: Array(Math.floor(L / STEP) + 2).fill(false) });
  const a = { ...line([north(2, 0), north(2, 1000), north(2, 2000)]), H: flat(2000), front: 1950 };
  const b = { ...line([north(-2, 2000), north(-2, 1000), north(-2, 0)]), H: flat(2000), front: 190 };
  const t = turnLoop(a, b, 200, 200), P = t.coords.map(([lon, lat]) => [(lon - 77) * k, (lat - 28.6) * M]);
  for (let i = 1; i < P.length; i++) {
    near(t.s[i] - t.s[i - 1], Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), 1e-3);  // distances match the shape
    if (P[i][1] > 2000) assert.ok(t.s[i] - t.s[i - 1] < 5.5, `the new piece is finely drawn, at ${i}`);
  }
  near(P[0][0], 2, 1e-6); near(P[0][1], 1750, 1e-6);                     // from 200 m behind the arriving front
  near(P[P.length - 1][0], -2, 1e-6); near(P[P.length - 1][1], 1610, 1e-6); // to 200 m past the departing front
  const top = Math.max(...P.map(p => p[1]));
  assert.ok(top > 2000 + 110 + LOOP_R - 1 && top < 2000 + 140 + LOOP_R, `${top}`);  // out past the end, then round
  assert.ok(Math.max(...P.map(p => Math.abs(p[0]))) <= LOOP_R + 0.01);  // no wider than the loop
  const at = d => slice(t.coords, t.s, d, d)[0].map((v, j) => (v - [77, 28.6][j]) * [k, M][j]);
  near(at(t.sIn)[1], 1950, 0.01); near(at(t.sOut)[1], 1810, 0.01);         // the two fronts, where they are
  near(at(t.sIn)[0], 2, 0.01); near(at(t.sOut)[0], -2, 0.01);
  assert.ok(t.sOut - t.sIn > 2 * Math.PI * LOOP_R);
  assert.ok(t.H.h.every(z => Math.abs(z - 12) < 1e-9) && t.H.h.length >= t.s[t.s.length - 1] / STEP);
  near(t.piece.s[t.piece.s.length - 1], t.s[t.s.length - 1] - 250 - 390, 1e-6);  // the new part alone: all but 250 m of a, 390 m of b
  // Tracks that do not end together get no loop.
  assert.equal(turnLoop(a, { ...b, coords: b.coords.map(([lon, lat]) => [lon - 0.001, lat]) }, 200, 200), null);
});

test('a turn on OSM\'s track: out past the crossover, change ends, back over it onto the other track', () => {
  const M = 111195, k = M * Math.cos(28.6 * Math.PI / 180), P = (x, y) => [77 + x / k, 28.6 + y / M], back = ([lon, lat]) => [(lon - 77) * k, (lat - 28.6) * M];
  const flat = (L, z = 12) => ({ h: Array(Math.floor(L / STEP) + 2).fill(z), tunnel: Array(Math.floor(L / STEP) + 2).fill(false) });
  // Routes end at the platforms (y = 0); OSM's tail tracks go on to y = 400, a crossover joins them
  // from x = 2, y = 150 back to x = -2, y = 100. OSM's east way lies 3 m east of the route.
  const a = { coords: [P(2, -1000), P(2, 0)], s: [0, 1000], H: flat(1000), front: 1000 };
  const b = { coords: [P(-2, 0), P(-2, -1000)], s: [0, 1000], H: flat(1000, 12), front: 0 };
  const legs = [[P(5, 0), P(5, 150), P(5, 340)], [P(5, 340), P(5, 150), P(-2, 100), P(-2, 0)]];
  const t = osmTurn(a, b, legs, 190, 200, 200);
  assert.equal(t.phases.length, 2);
  const [one, two] = t.phases, at = (ph, d) => back(slice(ph.coords, ph.s, d, d)[0]);
  near(at(one, one.sIn)[0], 2, 0.01); near(at(one, one.sIn)[1], 0, 0.01);        // from the arriving front, on the route
  near(at(one, one.sIn - 150)[1], -150, 0.01);                                    // its cars behind it on the route
  near(at(one, one.sOut)[0], 5, 0.01); near(at(one, one.sOut)[1], 340, 0.01);    // out to the change of ends, on OSM's way
  assert.ok(Math.abs(at(one, one.sIn + 30)[0] - 3.5) < 0.01);                      // eased across, half way at 30 m
  near(at(two, two.sIn)[1], 150, 0.01);                                           // its new front, a train's length back from there
  near(at(two, two.sOut)[0], -2, 0.01); near(at(two, two.sOut)[1], 0, 0.01);    // to the departing front
  near(at(two, two.sOut + 150)[1], -150, 0.01);                                   // and on along the departing route
  assert.ok(one.H.h.every(z => Math.abs(z - 12) < 1e-9) && two.H.h.every(z => Math.abs(z - 12) < 1e-9));
  // Drawn: the way out, and the way back from where it leaves the way out.
  assert.equal(t.pieces.length, 2);
  assert.ok(back(t.pieces[1].coords[0])[1] <= 150 + 0.01 && back(t.pieces[1].coords[0])[1] >= 149);
  // A loop is one phase, front to front.
  const loop = osmTurn(a, b, [[P(2, 0), P(30, 100), P(0, 150), P(-30, 100), P(-2, 0)]], 0, 200, 200);
  assert.equal(loop.phases.length, 1);
  near(at(loop.phases[0], loop.phases[0].sOut)[0], -2, 0.01);
});

test('the headlamp pool bends onto the track ahead: the whole 30 m round a curve, shorter at a corner', () => {
  const k = 1 / M, ll = (x, y) => [77 + x / (M * Math.cos(28.6 * Math.PI / 180)), 28.6 + y * k], back = ([lon, lat]) => [(lon - 77) * M * Math.cos(28.6 * Math.PI / 180), (lat - 28.6) * M];
  const way = pts => { const coords = pts.map(([x, y]) => ll(x, y)), s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { coords, s }; };
  // The pool's centre line, from beamAhead's answer, back on the map: the car runs east, bogies at x 41.6 and 56.4.
  const pool = ([y0, h, kk, share], d) => arcPoint([60.2, y0], h, kk, d * share);
  // Straight east: the whole pool, straight on.
  const st = way([[0, 0], [200, 0]]), b1 = beamAhead(st.coords, st.s, 60.2, ll(41.6, 0), ll(56.4, 0));
  b1.forEach((v, i) => near(v, [0, 0, 0, 1][i], 1e-6));
  // A right angle 10 m past the nose: the pool stops at the corner, straight on.
  const kink = way([[0, 0], [70.2, 0], [70.2, -100]]), b2 = beamAhead(kink.coords, kink.s, 60.2, ll(41.6, 0), ll(56.4, 0));
  near(b2[3], 10 / 30, 1e-9); near(b2[2], 0, 1e-6);
  // A 60 m circle to the left, the car a chord on it: the whole 30 m, curving left, every point on the rails.
  const R = 60, c = d => [R * Math.sin(d / R), R - R * Math.cos(d / R)], circle = way(Array.from({ length: 300 }, (_, i) => c(i / 2)));
  const b3 = beamAhead(circle.coords, circle.s, 60.2, ll(...c(41.6)), ll(...c(56.4)));
  assert.equal(b3[3], 1);
  near(b3[2], 1 / R, 2e-4);
  // in the car's frame: from the middle of its bogies, along the line between them
  const mid = [(c(41.6)[0] + c(56.4)[0]) / 2, (c(41.6)[1] + c(56.4)[1]) / 2], head = Math.atan2(c(56.4)[1] - c(41.6)[1], c(56.4)[0] - c(41.6)[0]);
  for (const d of [0, 10, 20, 30]) {
    const [u, v] = arcPoint([11.2, b3[0]], b3[1], b3[2], d), x = mid[0] + u * Math.cos(head) - v * Math.sin(head), y = mid[1] + u * Math.sin(head) + v * Math.cos(head);
    const r = Math.hypot(x, y - R);
    assert.ok(Math.abs(r - R) < 0.3, `${d} m ahead is ${(r - R).toFixed(2)} m off the rails`);
  }
  // Bent to the side: a point 1 m to the left of a left-hand bend is nearer its centre.
  const [lx, ly] = arcPoint([0, 0], 0, 1 / R, 20, 1);
  near(Math.hypot(lx, ly - R), R - 1, 1e-9);
});
