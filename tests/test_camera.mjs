// Offline tests for web/camera.js and web/story.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cabView, view } from '../web/camera.js';
import { thin } from '../web/story.js';
import { CAR_M, GAP_M } from '../web/motion.js';

// A straight track running east from (77, 28.6), 2 km, at street level.
const M = 111320, KX = M * Math.cos(28.6 * Math.PI / 180);
const east = x => [77 + x / KX, 28.6];
const track = { coords: [east(0), east(2000)], s: [0, 2000], H: { h: Array(202).fill(0), tunnel: Array(202).fill(false) }, cars: 4 };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('from above: on the middle of the train, turned along the track', () => {
  const v = view(track, 1000);
  near((v.center[0] - 77) * KX, 1000 - (4 * CAR_M + 3 * GAP_M) / 2, 0.01);
  near(v.bearing, 90, 1e-6);
});

test('from the cab: looking down the line from a driver\u2019s eye, 3 m up', () => {
  const c = cabView(track, 1000, 800);
  assert.equal(c.pitch, 85);
  near(c.bearing, 90, 1e-6);
  // The eye 2 m ahead of the front; MapLibre looks at a centre 1.5 screen heights from the eye.
  const far = 3 / Math.cos(85 * Math.PI / 180), ahead = far * Math.sin(85 * Math.PI / 180);
  near((c.center[0] - 77) * KX, 1002 + ahead, 0.01);
  near(c.zoom, Math.log2(40075016.686 * Math.cos(28.6 * Math.PI / 180) * 1.5 * 800 / (512 * far)), 1e-9);
});

test('the opening draws each track from fewer points, keeping its ends', () => {
  const d = { coords: Array.from({ length: 101 }, (_, i) => east(i * 10)), s: Array.from({ length: 101 }, (_, i) => i * 10) };
  const t = thin(d);
  assert.deepEqual(t.s, [0, 40, 80, ...Array.from({ length: 22 }, (_, i) => 120 + 40 * i), 1000].filter((x, i, a) => a.indexOf(x) === i));
  assert.deepEqual(t.coords[t.coords.length - 1], d.coords[100]);
});
