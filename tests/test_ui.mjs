// Offline tests for web/ui.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapSheet, nearestDot, walkText, fade, lineMark, darkText, clockStep } from '../web/ui.js';
import { readFileSync, existsSync } from 'node:fs';

test('the sheet settles at the nearest stop, or the next one the way it was flicked', () => {
  const stops = [60, 380, 590];
  assert.equal(snapSheet(200, 0, stops), 60);
  assert.equal(snapSheet(240, 0.1, stops), 380);
  assert.equal(snapSheet(500, -0.2, stops), 590);
  assert.equal(snapSheet(100, 0.9, stops), 380);   // flicked up past nothing yet: the next stop up
  assert.equal(snapSheet(560, -0.9, stops), 380);  // flicked down
  assert.equal(snapSheet(590, 2, stops), 590);     // already at the top
  assert.equal(snapSheet(60, -2, stops), 60);
});

test('nearestDot picks the closest dot in reach', () => {
  const dots = [[10, 5, 'a'], [20, 5, 'b'], [50, 9, 'c']];
  assert.equal(nearestDot(dots, 14, 6, 8), 'a');
  assert.equal(nearestDot(dots, 17, 5, 8), 'b');
  assert.equal(nearestDot(dots, 35, 5, 8), null);
  assert.equal(nearestDot([], 0, 0, 8), null);
});

test('walkText gives the distance and an estimated walk', () => {
  assert.equal(walkText('Rajiv Chowk', 104), 'Rajiv Chowk is 100 m away in a straight line, about 2 min on foot.');
  assert.equal(walkText('Saket', 1460), 'Saket is 1.5 km away in a straight line, about 24 min on foot.');
  assert.equal(walkText('A', 5), 'A is 10 m away in a straight line, about 1 min on foot.');
});

test('fade moves a colour towards white', () => {
  assert.equal(fade('#3b76c0', 0), '#3b76c0');
  assert.equal(fade('#3b76c0', 1), '#ffffff');
  assert.equal(fade('#000000', 0.75), '#bfbfbf');
});

test('each line has its own mark, and light colours take dark text', () => {
  assert.deepEqual(['LN1', 'LN3', 'LN4', 'LN7EXTN', 'LN9', 'LN10', 'LN11'].map(lineMark), ['1', '3', '4', '7', '9', 'A', 'R']);
  assert.equal(darkText('#f6d71a'), true);   // Yellow
  assert.equal(darkText('#ed91c9'), true);   // Pink
  assert.equal(darkText('#3b76c0'), false);  // Blue
  assert.equal(darkText('#c0282c'), false);  // Red
  assert.equal(darkText('#808080'), false);  // Grey: white reads at 3.9:1, dark at 5.3:1, but it is a mid tone
});

test('the arrows step the clock a minute, ten with Shift; other keys not at all', () => {
  assert.deepEqual([clockStep('ArrowLeft', false), clockStep('ArrowRight', false), clockStep('ArrowRight', true)], [-60, 60, 600]);
  for (const k of ['ArrowUp', ' ', 'a']) assert.equal(clockStep(k, false), 0);
});

test("the app manifest's icons are there", () => {
  const dir = new URL('../web/', import.meta.url), m = JSON.parse(readFileSync(new URL('manifest.webmanifest', dir)));
  assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'));
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, dir)), i.src);
});
