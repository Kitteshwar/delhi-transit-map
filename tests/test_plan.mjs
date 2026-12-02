// Offline tests for web/plan.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connections, changes, fastest, BRANCH_CHANGE_S } from '../web/plan.js';

// A trip calling at stops every `hop` seconds from t, a 30 s stand at each.
const trip = (line, stops, t, hop = 120) => ({ line, stops, at: stops.map((_, i) => [i ? t + i * hop - 30 : null, i < stops.length - 1 ? t + i * hop : null]) });
// Red A-B-C, Blue C-D-E (change at C, 4 min), a slow Red train on to E, and Green E-F a walk from E.
const TRIPS = [
  trip('LN1', ['A', 'B', 'C'], 1000), trip('LN1', ['A', 'B', 'C'], 1600),
  trip('LN3', ['C', 'D', 'E'], 1100), trip('LN3', ['C', 'D', 'E'], 1500), trip('LN3', ['C', 'D', 'E'], 1900),
  trip('LN1', ['C', 'X', 'Y', 'E'], 1300, 400),
  trip('LN2', ['F', 'G'], 2000),
];
const CH = changes(TRIPS, [{ from: 'C', to: 'C', lines: ['LN1', 'LN3'], minutes: 4 }, { from: 'E', to: 'F', lines: ['LN3', 'LN2'], minutes: 3 }]);
const plan = (a, b, t) => fastest(connections(TRIPS), TRIPS, CH, a, b, t);

test('the earliest arrival, changing lines with DMRC\u2019s time', () => {
  const r = plan('A', 'E', 900);
  // Red at 1000 reaches C at 1210; the 4-minute change misses Blue's 1100 and makes 1500, at E 1710.
  // Staying on Red's slow train (C 1300, E 2470) is later.
  assert.equal(r.arrive, 1500 + 240 - 30);
  assert.deepEqual(r.legs.map(l => (l.lines ? `change ${l.from}` : `${TRIPS[l.trip].line} ${l.from}-${l.to} ${l.dep}`)), ['LN1 A-C 1000', 'change C', 'LN3 C-E 1500']);
  assert.deepEqual([r.legs[1].dep, r.legs[1].arr], [1210, 1450]);
});

test('a later start takes the next trains; none left is no way', () => {
  assert.equal(plan('A', 'C', 1001).arrive, 1600 + 240 - 30);
  assert.equal(plan('A', 'C', 1700), null);
  assert.equal(plan('A', 'Q', 900), null);
  assert.deepEqual(plan('B', 'B', 900), { arrive: 900, legs: [] });
});

test('a walk to another station is a change, and lines at one station without a time take two minutes', () => {
  const r = plan('C', 'G', 1000);
  assert.deepEqual(r.legs.map(l => (l.lines ? `walk ${l.from}-${l.to}` : `${l.from}-${l.to}`)), ['C-E', 'walk E-F', 'F-G']);
  assert.equal(r.arrive, 2000 + 120 - 30);
  const both = changes([trip('LN3', ['YB', 'Z'], 0), trip('LN4', ['YB', 'V'], 0)], [{ from: 'YB', to: 'YB', lines: ['LN3', 'LN4'], minutes: 0 }]);
  assert.deepEqual(both.out.get('YB LN3').get('YB LN4'), { s: BRANCH_CHANGE_S, guessed: true });  // DMRC's 0 is none given
  assert.equal(r.legs[1].guessed, false);
});
