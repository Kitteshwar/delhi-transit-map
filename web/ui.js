// Pure helpers for the page's controls, for the tests.

// Where the phone sheet settles when let go at height h (px) moving at v (px/ms, upwards positive):
// flicked, at the next of `stops` (heights, ascending) the way it went; otherwise the nearest.
export function snapSheet(h, v, stops, flick = 0.4) {
  if (v > flick) return stops.find(s => s > h + 1) ?? stops[stops.length - 1];
  if (v < -flick) return [...stops].reverse().find(s => s < h - 1) ?? stops[0];
  return stops.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a));
}

// The key of the dot ([x, y, key]) nearest (x, y) and no further than `within`, else null.
export function nearestDot(dots, x, y, within) {
  let best = null, bestD = within;
  for (const [dx, dy, key] of dots) {
    const d = Math.hypot(dx - x, dy - y);
    if (d <= bestD) { bestD = d; best = key; }
  }
  return best;
}

// How far a station m metres away in a straight line is: streets add about a third, walked at 80 m
// a minute.
export function walkText(name, m) {
  const far = m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
  return `${name} is ${far} away in a straight line, about ${Math.max(1, Math.round(m * 1.3 / 80))} min on foot.`;
}

// A #rrggbb colour taken fraction f of the way to white.
export const fade = (hex, f) => `#${[1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * (1 - f)).toString(16).padStart(2, '0')).join('')}`;
