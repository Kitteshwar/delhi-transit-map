// The camera on a train: from above, on its middle and turned along the track, or from the cab.
// d is a track {coords, s, H, cars} with distances s along it; front, the train's front on it.
import { slice, trainLength } from './motion.js';
import { heightAt } from './scene.js';

// Driver's view: the camera 2 m ahead of the cab at a driver's eye height, 3 m over the rails
// (underground, 2 m over the street: MapLibre's camera stays above ground), looking down the line.
// MapLibre places its camera from the centre it looks at, a zoom and a pitch: worked back from the
// eye here, with its default 36.87 degree field of view (1.5 screen heights to the centre).
export const cabView = (d, front, height) => {
  const s0 = Math.min(front + 2, d.s[d.s.length - 1] - 5), [a] = slice(d.coords, d.s, s0 - 5, s0 - 5), [b] = slice(d.coords, d.s, s0 + 5, s0 + 5);
  const bearing = Math.atan2((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI, pitch = 85;
  const eye = slice(d.coords, d.s, s0, s0)[0], h = Math.max(heightAt(d.H, s0) + 3, 2), far = h / Math.cos(pitch * Math.PI / 180);
  const ahead = far * Math.sin(pitch * Math.PI / 180), br = bearing * Math.PI / 180, kx = 111320 * Math.cos(eye[1] * Math.PI / 180);
  const center = [eye[0] + ahead * Math.sin(br) / kx, eye[1] + ahead * Math.cos(br) / 111320];
  const zoom = Math.log2(40075016.686 * Math.cos(center[1] * Math.PI / 180) * 1.5 * height / (512 * far));
  return { center, zoom, pitch, bearing };
};

// From above: the middle of the train and the way the track runs there (degrees from north).
export const view = (d, front) => {
  const mid = Math.max(front - trainLength(d.cars) / 2, 10), [a] = slice(d.coords, d.s, mid - 10, mid - 10), [b] = slice(d.coords, d.s, mid + 10, mid + 10);
  return { center: slice(d.coords, d.s, mid, mid)[0], bearing: Math.atan2((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI };
};
