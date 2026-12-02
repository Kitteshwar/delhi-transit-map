// The opening: each line drawn in from its first station, a line at a time, then the stations and
// trains fade in. groups are the legend's lines ({color}), dirs the page's directions; resolves
// once the trains are in. focused() says whether a line is picked out (its own opacity then).
import { slice } from './motion.js';

const fc = features => ({ type: 'FeatureCollection', features });
// A track ({coords, s}) with points only every `every` metres or more, enough to draw it growing.
export const thin = (d, every = 40) => {
  const c = [], s = [];
  d.coords.forEach((p, i) => { if (!i || i === d.coords.length - 1 || d.s[i] - s[s.length - 1] >= every) { c.push(p); s.push(d.s[i]); } });
  return { coords: c, s };
};

export const reveal = ({ map, groups, dirs, trains, focused }) => new Promise(resolve => {
  const runs = groups.map(g => dirs.filter(d => d.color === g.color && d.dir === 'forward').map(thin));
  map.addSource('reveal', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'reveal', type: 'line', source: 'reveal', paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': 0.85 } }, 'stops');
  trains.setFade(0);
  const EACH = 450, GAP = 110, ALL = (groups.length - 1) * GAP + EACH, t0 = performance.now();
  const step = now => {
    const e = now - t0, feats = [];
    groups.forEach((g, i) => {
      const f = Math.min(Math.max((e - i * GAP) / EACH, 0), 1);
      if (f) for (const r of runs[i]) feats.push({ type: 'Feature', properties: { color: g.color }, geometry: { type: 'LineString', coordinates: slice(r.coords, r.s, 0, f * r.s[r.s.length - 1]) } });
    });
    map.getSource('reveal').setData(fc(feats));
    if (e < ALL) return requestAnimationFrame(step);
    if (!focused()) map.setPaintProperty('track', 'line-opacity', 0.55);
    for (const [layer, props] of [['stops', ['circle-opacity', 'circle-stroke-opacity']], ['names', ['text-opacity']]]) for (const p of props) map.setPaintProperty(layer, p, 1);
    setTimeout(() => { map.removeLayer('reveal'); map.removeSource('reveal'); }, 400);  // once the track has faded in under it
    const f0 = performance.now(), up = now2 => { const f = Math.min((now2 - f0) / 400, 1); trains.setFade(f); if (f < 1) requestAnimationFrame(up); else resolve(); };
    requestAnimationFrame(up);
  };
  requestAnimationFrame(step);
});
