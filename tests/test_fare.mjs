// Offline tests for web/fare.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fareFor, network, route, routeFare } from '../web/fare.js';

test('fares by distance slab, a slab cheaper on Sundays', () => {
  // DMRC's planner on 2 and 6 December 2026 (Wednesday, Sunday): Rajiv Chowk to Mandi House,
  // Central Secretariat, INA, Qutub Minar and Huda City Centre; Rithala to Noida Electronic City.
  const cases = [[1300, 11, 11], [2200, 21, 11], [7400, 32, 21], [15000, 43, 32], [27000, 54, 43], [52000, 64, 54]];
  for (const [m, weekday, sunday] of cases) {
    assert.equal(fareFor(m), weekday, `${m} m`);
    assert.equal(fareFor(m, true), sunday, `${m} m on a Sunday`);
  }
  assert.equal(fareFor(2000), 11); assert.equal(fareFor(2001), 21);
});

// A: Red 1-2-3, Blue 3-4-5 (3 is an interchange), Yellow 6-7 a walk from 5, and a long way round
// on Green from 1 to 5 that is shorter but changes twice more.
const NET = network([
  { from: 'S1', to: 'S2', m: 1000, line: 'LN1' }, { from: 'S2', to: 'S3', m: 1000, line: 'LN1' },
  { from: 'S3', to: 'S4', m: 2000, line: 'LN3' }, { from: 'S4', to: 'S5', m: 2000, line: 'LN3' },
  { from: 'S6', to: 'S7', m: 3000, line: 'LN2' }, { from: 'S8', to: 'S9', m: 900, line: 'LN10' },
], [{ from: 'S5', to: 'S6', lines: ['LN3', 'LN2'], minutes: 6 }, { from: 'S7', to: 'S8', lines: ['LN2', 'LN10'], minutes: 3 }, { from: 'S3', to: 'S3', lines: ['LN1', 'LN3'], minutes: 4 }]);

test('the shortest way, its legs and its changes', () => {
  const r = route(NET, 'S1', 'S5');
  assert.equal(r.m, 6000);
  assert.deepEqual(r.legs, [{ line: 'LN1', from: 'S1', to: 'S3' }, { line: 'LN3', from: 'S3', to: 'S5' }]);  // a change at S3, no walk
  assert.equal(routeFare(r), 32);
  const walk = route(NET, 'S2', 'S7');
  assert.deepEqual(walk.legs.map(l => l.line), ['LN1', 'LN3', null, 'LN2']);  // a walk from S5 to S6
  assert.equal(walk.m, 1000 + 4000 + 3000);
  assert.equal(routeFare(route(NET, 'S6', 'S9')), null);  // onto the Airport Express: its own fares
  assert.equal(route(NET, 'S1', 'S99'), null);
  assert.equal(routeFare(route(NET, 'S3', 'S3')), 0);
  assert.deepEqual(route(NET, 'S3', 'S3').legs, []);
});
