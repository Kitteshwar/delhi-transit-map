// Offline tests for web/motion.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { profile, along, plan, trainFront, doorsAt, DOOR_S, nextDepartures, tripSpan, countRunning, ringTurns, turnbacks, turnTimes, nightAt, arrivals, waiting, secs, clockSecs, trainLength, DWELL, CAR_M, GAP_M } from '../web/motion.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('a run covers its distance in its time and ends at rest', () => {
  for (const [d, t] of [[617, 83], [1751, 156]]) {
    const p = profile(d, t);
    near(p.ta + p.tc + p.tb, t);
    near(along(p, t), d);
    near(along(p, t + 100), d);
  }
  const late = profile(1000, 40);  // not enough time: the fastest run, arriving late
  assert.ok(late.ta + late.tc + late.tb > 40);
  near(along(late, 1e6), 1000);
});

test('the front waits at the first platform, runs, then waits at the last', () => {
  const stops = [{ code: 'A', s: 0, platform: null }, { code: 'B', s: 1000, platform: { s_end: 1100 } }];
  const p = plan(stops, [{ from: 'A', to: 'B', seconds: 100 }], 2000);
  assert.deepEqual(p.front, [91.5, 1100]);
  assert.equal(trainFront(p, -DWELL - 1), null);
  assert.equal(trainFront(p, -5), 91.5);
  near(trainFront(p, 100 - DWELL), 1100);
  assert.equal(trainFront(p, 100 + DWELL), 1100);
  assert.equal(trainFront(p, 100 + DWELL + 1), null);
  let prev = 0;
  for (let t = 0; t <= 100; t += 0.5) { const f = trainFront(p, t); assert.ok(f >= prev); prev = f; }
  assert.throws(() => plan(stops, [{ from: 'B', to: 'A', seconds: 100 }], 2000));
});

test('doors open a second after the train stops and shut two seconds before it leaves', () => {
  const stops = [{ code: 'A', s: 0, platform: null }, { code: 'B', s: 1000, platform: { s_end: 1100 } }];
  const p = plan(stops, [{ from: 'A', to: 'B', seconds: 100 }], 2000), run = p.legs[0].run, arrive = run.ta + run.tc + run.tb;
  assert.equal(doorsAt(p, -DWELL - 1), null);
  assert.deepEqual(doorsAt(p, -DWELL + 1), { stop: 0, open: 0 });
  assert.deepEqual(doorsAt(p, -DWELL + 1 + DOOR_S), { stop: 0, open: 1 });
  assert.deepEqual(doorsAt(p, -2), { stop: 0, open: 0 });
  assert.equal(doorsAt(p, 10), null);  // running
  assert.deepEqual(doorsAt(p, arrive + 1 + DOOR_S / 2), { stop: 1, open: 0.5 });
  assert.deepEqual(doorsAt(p, 100 + DWELL - 2 - DOOR_S), { stop: 1, open: 1 });
  assert.deepEqual(doorsAt(p, 200, -DWELL, 300), { stop: 1, open: 1 });  // a ring train waiting for its next departure
  assert.equal(doorsAt(p, 100 + DWELL + 1), null);
});

test('the next trains to leave a stop, a live correction included', () => {
  const stops = [{ code: 'A', s: 0, platform: null }, { code: 'B', s: 1000, platform: null }, { code: 'C', s: 2000, platform: null }];
  const p = plan(stops, [{ from: 'A', to: 'B', seconds: 100 }, { from: 'B', to: 'C', seconds: 100 }], 3000);
  const deps = [1000, 1300, 1600, 1900];
  assert.deepEqual(nextDepartures(p, deps, 1, 1350), [{ k: 1, at: 1400 }, { k: 2, at: 1700 }, { k: 3, at: 2000 }]);
  assert.deepEqual(nextDepartures(p, deps, 0, 1300, 2), [{ k: 1, at: 1300 }, { k: 2, at: 1600 }]);
  assert.deepEqual(nextDepartures(p, deps, 1, 1350, 1, k => (k === 1 ? 400 : 0)), [{ k: 2, at: 1700 }]);  // k 1 now at 1800
  assert.deepEqual(nextDepartures(p, deps, 1, 2100), []);
  assert.deepEqual(nextDepartures(p, deps, 1, 1350, 2, () => 0, k => k !== 2), [{ k: 1, at: 1400 }, { k: 3, at: 2000 }]);  // 2 does not call
});

test('a short trip is shown from a dwell before its first stop to a dwell after its last', () => {
  const stops = [0, 1, 2, 3].map(i => ({ code: 'ABCD'[i], s: 1000 * i, platform: null }));
  const p = plan(stops, [0, 1, 2].map(i => ({ from: 'ABCD'[i], to: 'ABCD'[i + 1], seconds: 100 })), 4000);
  assert.deepEqual(tripSpan(p, 0, 3), [-DWELL, p.total + DWELL]);  // end to end, as trainFront's defaults
  const [from, until] = tripSpan(p, 1, 2);
  assert.deepEqual([from, until], [100 - DWELL, 200]);
  assert.equal(trainFront(p, from - 1, from, until), null);
  assert.equal(trainFront(p, from, from, until), p.front[1]);  // waiting at its first stop
  assert.equal(trainFront(p, until, from, until), p.front[2]);  // at its last, doors still open
  assert.equal(doorsAt(p, until - 10, from, until).stop, 2);
  assert.equal(trainFront(p, until + 1, from, until), null);
});

test('night falls after sunset and lifts after sunrise, earlier in winter', () => {
  const winter = new Date(2026, 11, 21), summer = new Date(2026, 5, 21);
  assert.equal(nightAt(12 * 3600, winter), 0); assert.equal(nightAt(23 * 3600, winter), 1); assert.equal(nightAt(3 * 3600, summer), 1);
  assert.equal(nightAt(18 * 3600 + 1800, winter), 1);  // dark by 18:30 in December (sunset about 17:30)
  assert.ok(nightAt(18 * 3600 + 1800, summer) < 0.1);  // still light in June (sunset about 19:20)
  assert.equal(nightAt(25 * 3600, winter), nightAt(3600, winter));  // the night after counts on
});

test('passengers gather between trains, more in the peaks, and board while a train stands', () => {
  assert.ok(arrivals(9 * 3600) > 2 * arrivals(13 * 3600) && arrivals(18 * 3600) > 2 * arrivals(13 * 3600));
  assert.equal(waiting(9 * 3600, 9 * 3600), 0);
  assert.equal(waiting(9 * 3600, 9 * 3600 - 180), Math.round(0.12 * 180));
  assert.equal(waiting(9 * 3600, 9 * 3600 - 3000), 60);  // a platform holds 60 here
  const before = waiting(9 * 3600, 9 * 3600 - 180 - DWELL);
  assert.equal(waiting(9 * 3600, 9 * 3600 - 180 - DWELL, DWELL), before);  // just in: none on board yet
  assert.equal(waiting(9 * 3600, 9 * 3600 - 180 - DWELL, 1), 0);  // about to leave: all on board
});

test('on a ring the train back at the start takes the next departure, if it leaves before the one behind', () => {
  const p = { total: 1000 };  // a lap: 1000 s from leaving the first station to being ready to leave again
  // Every 300 s, then every 600 s from 1200: trains come back every 300 s but are only needed every 600 s.
  const deps = [0, 300, 600, 900, 1200, 1800, 2400];
  const { stay, held } = ringTurns(p, deps);
  // The 0 train is back at 1000 and leaves again at 1200, before the 300 train is back at 1300. The
  // 300 train is back at 1300 but the next departure, 1800, is after the 600 train is back (1600):
  // it leaves service, and the 600 train takes 1800. Likewise the 900 train goes, the 1200 one takes 2400.
  assert.deepEqual(held, [false, false, false, false, true, true, true]);
  const gone = 1000 + DWELL;
  assert.deepEqual(stay, [1200, gone, 1200, gone, 1200, gone, gone]);
  const lap = plan([{ code: 'A', s: 0, platform: { s_end: 100 } }, { code: 'B', s: 900, platform: { s_end: 1000 } }],
    [{ from: 'A', to: 'B', seconds: 1000 }], 2000);
  const shown = (k, t) => trainFront(lap, t - deps[k], held[k] ? 0 : -DWELL, stay[k]);
  assert.equal(shown(0, 1150), 1000);   // waiting at the end of its lap
  assert.equal(shown(4, 1190), null);   // the 1200 departure is that same train, not a second one
  assert.equal(shown(4, 1200), 100);
});

test('the coach count sets the train length and where it stops at an unmapped platform', () => {
  assert.equal(trainLength(8), 8 * CAR_M + 7 * GAP_M);
  const stops = [{ code: 'A', s: 0, platform: null }, { code: 'B', s: 1000, platform: null }];
  const p = plan(stops, [{ from: 'A', to: 'B', seconds: 100 }], 2000, 6);
  assert.deepEqual(p.front, [trainLength(6) / 2, 1000 + trainLength(6) / 2]);
});

// The page and headways.py must agree on how many trains run at once.
test('real Blue Line data: most trains at once on the timetable, and every hop is on time', () => {
  const schedule = JSON.parse(readFileSync(new URL('../data/schedule.json', import.meta.url)));
  const expected = { LN3: 70, LN4: 8 };  // most at once on DMRC's timetable (fetch_dmrc_timetable.py), short trips as short, weekday
  for (const code of ['LN3', 'LN4']) {
    const fc = JSON.parse(readFileSync(new URL(`../data/track/${code}.geojson`, import.meta.url)));
    const dirs = fc.features.filter(f => f.properties.kind === 'track').map(t => {
      const dir = t.properties.direction;
      const stops = fc.features.filter(f => f.properties.kind === 'stop' && f.properties.direction === dir)
        .map(f => f.properties).sort((a, b) => a.seq - b.seq);
      const p = plan(stops, t.properties.hops, t.properties.length_m);
      p.legs.forEach((leg, i) => assert.ok(leg.run.ta + leg.run.tc + leg.run.tb <= t.properties.hops[i].seconds - DWELL + 1e-6));
      const ext = schedule.lines[code].weekday[`${dir}_stops`];  // [first, last] stop per train, where some run short
      return { p, deps: schedule.lines[code].weekday[dir].map(secs), span: k => (ext ? tripSpan(p, ...ext[k]) : []) };
    });
    let most = 0;
    for (let t = 4 * 3600; t <= 25 * 3600; t += 30) most = Math.max(most, dirs.reduce((n, d) => n + d.deps.filter((dep, k) => trainFront(d.p, t - dep, ...d.span(k)) !== null).length, 0));
    assert.equal(most, expected[code], code);
  }
});

test('countRunning counts the trains shown at each step', () => {
  const spans = [[0, 100], [50, 250], [100, 100], [300, 400], [-50, -10]];
  assert.deepEqual(countRunning(spans, 0, 300, 50), [1, 2, 3, 1, 1, 1, 1]);
  assert.deepEqual(countRunning([], 0, 100, 50), [0, 0, 0]);
});

test('nightAt takes sunrise and sunset when given', () => {
  const winter = new Date(2026, 11, 1), sun = [7 * 3600, 17 * 3600];
  assert.equal(nightAt(6 * 3600, winter, sun), 1);             // an hour before sunrise
  assert.equal(nightAt(7 * 3600, winter, sun), 0.5);           // half way through dawn
  assert.equal(nightAt(17 * 3600 + 1800, winter, sun), 1);
  assert.equal(nightAt(12 * 3600, winter, sun), 0);
});

test('a train arriving at the end of its trip turns back to the next free departure in reach', () => {
  // Arrivals at 100, 400 and 410; departures at 150 (too soon), 300, 700 and 5000 (too late).
  assert.deepEqual(turnbacks([400, 100, 410], [700, 150, 300, 5000]), [0, 2, null]);
  assert.deepEqual(turnbacks([], [1, 2]), []);
  assert.deepEqual(turnbacks([0], [120]), [0]);
});

test('clockSecs reads a clock time in the service day, 05:00 to 01:00', () => {
  assert.equal(clockSecs('05:00'), 18000);
  assert.equal(clockSecs('9:05'), 9 * 3600 + 300);
  assert.equal(clockSecs('00:30'), 24.5 * 3600);  // the night after
  assert.equal(clockSecs('01:00'), 90000);
  for (const bad of ['01:01', '04:59', '03:00', '12:60', '24:00', '', '12:3', 'noon']) assert.equal(clockSecs(bad), null, bad);
});

test('a turning train waits part way round until the train ahead has left the platform', () => {
  const legs = [{ time: 50, stay: 0 }, { time: 50, stay: 0 }];
  // The first goes straight round and stands at the platform until it leaves at 1030.
  const [one, two] = turnTimes([{ left: 0, by: 1000, before: -Infinity }, { left: 100, by: 1300, before: 1030 }], legs);
  assert.deepEqual(one, [0, 50]);
  assert.deepEqual(two, [100, 1010]);  // round to the far side at 150, on at 1010: in 30 s after the first left
  // Nothing ahead: straight round, with the least stand between stretches.
  assert.deepEqual(turnTimes([{ left: 5, by: 900, before: 0 }], [{ time: 40, stay: 0 }, { time: 40, stay: 60 }]), [[5, 105]]);
  // Not on the far side before the train ahead has moved off it.
  const [, late] = turnTimes([{ left: 0, by: 400, before: -Infinity }, { left: 10, by: 1000, before: 430 }], [{ time: 50, stay: 0 }, { time: 50, stay: 300 }]);
  assert.ok(late[0] + 50 >= 350 + 30, `reaches the far side at ${late[0] + 50}`);
  // Due before the platform is clear: keeps to time.
  assert.deepEqual(turnTimes([{ left: 100, by: 1050, before: 1030 }], legs)[0], [100, 1000]);
});

test('a turning train that would block its platform when the next comes in goes out of service', () => {
  const legs = [{ time: 50, stay: 0 }, { time: 50, stay: 0 }];
  // The first stands on the far side until 710, 30 s before it can be in after the one leaving at 730.
  const out = turnTimes([{ left: 0, by: 1000, before: 1030 - 300, next: 2000 }, { left: 100, by: 1300, before: 1030, next: 200 }, { left: 300, by: 1600, before: 1330 }], legs);
  assert.deepEqual(out[0], [0, 710]);
  assert.equal(out[1], null);                // would wait at its platform until 690, past the next train in at 200
  assert.deepEqual(out[2], [690, 1310]);     // so the third queues behind the first, not the one gone
});
