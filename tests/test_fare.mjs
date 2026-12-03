// Offline tests for web/fare.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byStations, cardFare, fareFor, holidayOn, network, offPeak, route, routeFare } from '../web/fare.js';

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
  assert.deepEqual(r.legs, [{ line: 'LN1', from: 'S1', to: 'S3', m: 2000, n: 2 }, { line: 'LN3', from: 'S3', to: 'S5', m: 4000, n: 2 }]);  // a change at S3, no walk
  assert.equal(routeFare(r), 32);
  const walk = route(NET, 'S2', 'S7');
  assert.deepEqual(walk.legs.map(l => l.line), ['LN1', 'LN3', null, 'LN2']);  // a walk from S5 to S6
  assert.equal(walk.m, 1000 + 4000 + 3000);
  assert.equal(routeFare(route(NET, 'S6', 'S9')), null);  // onto the Airport Express, with no table: no fare
  assert.equal(route(NET, 'S1', 'S99'), null);
  assert.equal(routeFare(route(NET, 'S3', 'S3')), 0);
  assert.deepEqual(route(NET, 'S3', 'S3').legs, []);
});

test('the Airport Express and Rapid Metro by table, each part of a trip paid apart', () => {
  // DMRC's planner, 2 and 6 December 2026: Rajiv Chowk-Terminal 3 ₹75 both days (₹11 Yellow + ₹64),
  // Kashmere Gate-Terminal 3 ₹85 and ₹75 (₹21 or ₹11 + ₹64), Rajiv Chowk-Sector 55-56 ₹74 and ₹63
  // (₹54 or ₹43 to Sikanderpur + ₹20), Millennium City Centre-Sector 55-56 ₹41 and ₹31.
  const net = network([
    { from: 'KG', to: 'RCK', m: 2400, line: 'LN2' }, { from: 'RCK', to: 'NDI', m: 1000, line: 'LN2' },
    { from: 'NDI', to: 'APOT', m: 18000, line: 'LN10' }, { from: 'RCK', to: 'SKRP', m: 26000, line: 'LN2' },
    { from: 'SKRP', to: 'HCC', m: 4000, line: 'LN2' }, { from: 'SKRP', to: 'S55', m: 6000, line: 'LN11' },
  ], [{ from: 'NDI', to: 'NDI', lines: ['LN2', 'LN10'], minutes: 8 }, { from: 'SKRP', to: 'SKRP', lines: ['LN2', 'LN11'], minutes: 5 }]);
  const tables = { LN10: { 'NDI APOT': 64 }, LN11: { 'S55 SKRP': 31 } };
  const fare = (a, b, sunday) => routeFare(route(net, a, b), sunday, tables);
  assert.equal(fare('RCK', 'APOT'), 75); assert.equal(fare('RCK', 'APOT', true), 75);
  assert.equal(fare('KG', 'APOT'), 85); assert.equal(fare('KG', 'APOT', true), 75);
  assert.equal(fare('RCK', 'S55'), 74); assert.equal(fare('RCK', 'S55', true), 63);
  assert.equal(fare('HCC', 'S55'), 41); assert.equal(fare('HCC', 'S55', true), 31);
  assert.equal(fare('SKRP', 'S55'), 31);  // on Rapid Metro alone, its table fare
  assert.equal(fare('NDI', 'APOT'), 64);
  assert.equal(routeFare(route(net, 'RCK', 'APOT'), false, {}), null);  // no table: no fare
});

test('the Aqua Line by stations travelled, NMRC\u2019s table, paid apart from DMRC\u2019s part', () => {
  // NMRC's fare table (2 Dec 2026): 1 station ₹10, 2 ₹15, 3-6 ₹20, 7-9 ₹30, 10-16 ₹40, 17 or more ₹50; Sunday 10, 10, 15, 20, 30, 40.
  const slabs = [[1, 10, 10], [2, 15, 10], [6, 20, 15], [9, 30, 20], [16, 40, 30], [null, 50, 40]];
  assert.deepEqual([1, 2, 3, 6, 7, 16, 17, 20].map(n => byStations(slabs, n)), [10, 15, 20, 20, 30, 40, 50, 50]);
  assert.deepEqual([1, 2, 3, 9, 20].map(n => byStations(slabs, n, true)), [10, 10, 15, 20, 40]);
  const net = network([
    { from: 'B1', to: 'SFTN', m: 3000, line: 'LN3' },
    ...['AQ01', 'AQ02', 'AQ03', 'AQ04'].slice(0, -1).map((c, i) => ({ from: c, to: `AQ0${i + 2}`, m: 1000, line: 'AQUA' })),
  ], [{ from: 'SFTN', to: 'AQ01', lines: ['LN3', 'AQUA'], minutes: 5 }]);
  const fare = (a, b, sunday) => routeFare(route(net, a, b), sunday, { AQUA: slabs });
  assert.equal(fare('AQ01', 'AQ04'), 20);  // 3 stations
  assert.equal(fare('AQ02', 'AQ01'), 10);
  assert.equal(fare('B1', 'AQ03'), 21 + 15);  // 3 km on the Blue Line, a walk, 2 stations on the Aqua Line
  assert.equal(fare('B1', 'AQ03', true), 11 + 10);
});

test('smart cards: 10% off, 20% leaving off peak Monday to Saturday; none on the Airport Express or Rapid Metro', () => {
  const r = lines => ({ legs: lines.map(line => ({ line })) });
  assert.deepEqual(cardFare(r(['LN2', 'LN3']), 43, 9 * 3600, 'weekday'), { fare: 38.7, offPeak: false });
  assert.deepEqual(cardFare(r(['LN2']), 43, 13 * 3600, 'saturday'), { fare: 34.4, offPeak: true });
  assert.deepEqual(cardFare(r(['LN2']), 32, 13 * 3600, 'sunday'), { fare: 28.8, offPeak: false });  // Sunday: 10% only
  assert.deepEqual(cardFare(r(['AQUA']), 40, 7 * 3600, 'weekday'), { fare: 36, offPeak: false });  // NMRC: 10%
  assert.equal(cardFare(r(['LN2', 'LN10']), 75, 9 * 3600, 'weekday'), null);
  assert.equal(cardFare(r(['LN3', null, 'AQUA']), 43, 9 * 3600, 'weekday'), null);
  assert.deepEqual([7, 8, 11, 12, 16, 17, 20, 21, 24.5].map(h => offPeak(h * 3600, 'weekday')), [true, false, false, true, true, false, false, true, true]);
});

test('the Sunday fares on the national holidays', () => {
  assert.equal(holidayOn('2027-01-26'), 'Republic Day');
  assert.equal(holidayOn('2026-10-02'), 'Gandhi Jayanti');
  assert.equal(holidayOn('2026-12-03'), undefined);
  assert.equal(holidayOn(null), undefined);
});
