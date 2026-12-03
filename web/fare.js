// Fares and routes between stations, worked out the way DMRC prices a trip: by the shortest
// distance over the network, in distance slabs, a slab cheaper on Sundays (checked against DMRC's
// journey planner: 661 of 677 station pairs on the same fare; the rest sit within 200 m of a slab
// edge, where DMRC's own distances differ from OSM's track). The Airport Express and Rapid Metro
// price by table instead (data/fares.json, the same every day), and a trip that uses them pays
// each part apart: the slabs for the distance on other lines on each side, plus the table fare,
// less Rapid Metro's ₹11 for starting or ending at Sikanderpur when the trip carries on on DMRC's
// lines (Rajiv Chowk to Sector 55-56: ₹54 to Sikanderpur, ₹20 on, ₹74). Pure, for the tests.

export const SLABS = [[2000, 11, 11], [5000, 21, 11], [12000, 32, 21], [21000, 43, 32], [32000, 54, 43], [Infinity, 64, 54]];  // [up to m, other days, Sunday]
export const OWN_FARES = ['LN10', 'LN11', 'AQUA'];

export const fareFor = (m, sunday = false) => SLABS.find(([up]) => m <= up)[sunday ? 2 : 1];

// DMRC charges the Sunday fares on the three national holidays (Republic Day, Independence Day and
// Gandhi Jayanti; DMRC, as reported by the New Indian Express, 25 Aug 2025), as NMRC does (its fare
// table). By IST date, YYYY-MM-DD; the holiday's name or undefined.
export const HOLIDAYS = { '01-26': 'Republic Day', '08-15': 'Independence Day', '10-02': 'Gandhi Jayanti' };
export const holidayOn = date => (date ? HOLIDAYS[date.slice(5)] : undefined);

// With a smart card: on DMRC's slab lines 10% off every journey, and 10% more when leaving the
// station off peak, before 08:00, from 12:00 to 17:00 and after 21:00, Monday to Saturday (DMRC on
// the 2025 fares, New Indian Express, 25 Aug 2025); on the Aqua Line 10% off (NMRC's fare table).
// The Airport Express and Rapid Metro have their own cards and rules: null for a trip using them.
// r a route, fare its token fare, exit the time of day it ends (seconds), day 'weekday' and so on.
export const offPeak = (exit, day) => { const h = Math.floor(exit / 3600) % 24; return day !== 'sunday' && (h < 8 || (h >= 12 && h < 17) || h >= 21); };
export function cardFare(r, fare, exit, day) {
  if (!r || !fare) return null;
  const lines = new Set(r.legs.map(l => l.line).filter(Boolean));
  if (lines.has('LN10') || lines.has('LN11')) return null;
  const aqua = lines.has('AQUA');
  if (aqua && lines.size > 1) return null;  // the two cards' rules on one trip: not published
  const off = !aqua && offPeak(exit, day);
  return { fare: Math.round(fare * (off ? 80 : 90)) / 100, offPeak: off };
}

// The network as a graph: hops [{from, to, m, line}] both ways, and a change between lines at a
// station (or a walk to another one, from DMRC's interchanges [{from, to, lines, minutes}]).
export function network(hops, changes) {
  const g = new Map(), add = (a, b, m, line) => (g.get(a) || g.set(a, []).get(a)).push({ to: b, m, line });
  for (const h of hops) { add(`${h.from} ${h.line}`, `${h.to} ${h.line}`, h.m, h.line); add(`${h.to} ${h.line}`, `${h.from} ${h.line}`, h.m, h.line); }
  for (const x of changes) {
    const [a, b] = [`${x.from} ${x.lines[0]}`, `${x.to} ${x.lines[1]}`];
    add(a, b, 0, null); add(b, a, 0, null);
  }
  const lines = new Map();  // station code -> its lines
  for (const k of g.keys()) { const [c, l] = k.split(' '); (lines.get(c) || lines.set(c, new Set()).get(c)).add(l); }
  return { g, lines };
}

// The shortest way from station a to b: {m, legs: [{line, from, to}], lines}, changes costing a
// metre so that of two ways the same length the one with fewer changes wins; null when b cannot be
// reached. A walk between two stations is a leg with line null.
export function route({ g, lines }, a, b) {
  if (!lines.has(a) || !lines.has(b)) return null;
  const dist = new Map(), prev = new Map(), heap = [];
  const push = (k, d) => { heap.push([d, k]); heap.sort((x, y) => x[0] - y[0]); };
  for (const l of lines.get(a)) { dist.set(`${a} ${l}`, 0); push(`${a} ${l}`, 0); }
  // Changing line at a station is free here; at the end, any of b's lines will do.
  const same = k => { const [c] = k.split(' '); return [...lines.get(c)].map(l => `${c} ${l}`).filter(x => x !== k); };
  let end = null;
  while (heap.length) {
    const [d, k] = heap.shift();
    if (d > dist.get(k)) continue;
    if (k.split(' ')[0] === b) { end = k; break; }
    for (const e of [...(g.get(k) || []), ...same(k).map(to => ({ to, m: 0, line: undefined }))]) {
      const nd = d + e.m + (e.line === undefined || e.line === null ? 1 : 0);
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, [k, e.line]); push(e.to, nd); }
    }
  }
  if (!end) return null;
  const steps = [];
  for (let k = end; prev.has(k); k = prev.get(k)[0]) steps.unshift([prev.get(k)[0], k, prev.get(k)[1]]);
  const legs = [];
  let m = 0;
  for (const [x, y, line] of steps) {
    const [cx] = x.split(' '), [cy, ly] = y.split(' ');
    if (line === undefined) continue;  // a change of line in the station
    const step = (g.get(x) || []).find(e => e.to === y);
    m += step.m;
    const last = legs[legs.length - 1];
    if (!line && cx === cy) continue;  // a change of line in one station, not a walk
    if (line && last && last.line === line) { last.to = cy; last.m += step.m; last.n += 1; }
    else legs.push({ line, from: cx, to: cy, m: step.m, n: 1 });
  }
  if (!legs.length) return { m: 0, legs: [], lines: [] };
  return { m, legs, lines: [...new Set(legs.map(l => l.line).filter(Boolean))] };
}

// The fare for a route: the slabs for each stretch on DMRC's own lines, plus the Airport Express or
// Rapid Metro table fare for each ride on those (tables: {LN10: {"A B": fare}, LN11: {...}}), and the
// Aqua Line's by stations travelled (tables.AQUA, byStations' slabs). null
// when a table has no fare for a ride, or there is no route.
export const SIKANDERPUR = 'SKRP';
// NMRC's fare by stations travelled: slabs [[up to n stations (null: any more), Monday to Saturday, Sunday]].
export const byStations = (slabs, n, sunday = false) => slabs.find(([up]) => up === null || n <= up)[sunday ? 2 : 1];
export function routeFare(r, sunday = false, tables = {}) {
  if (!r) return null;
  const parts = [];
  for (const l of r.legs) {
    const own = OWN_FARES.includes(l.line), last = parts[parts.length - 1];
    if (last && (own ? last.line === l.line : !last.own)) { last.to = l.to; last.m += l.m; last.n += l.n; }
    else parts.push({ own, line: own ? l.line : null, from: l.from, to: l.to, m: l.m, n: l.n });
  }
  const dmrc = parts.some(p => !p.own && p.m > 0);
  let fare = 0;
  for (const p of parts) {
    if (!p.own) { if (p.m > 0) fare += fareFor(p.m, sunday); continue; }
    const t = tables[p.line] || {}, f = Array.isArray(t) ? byStations(t, p.n, sunday) : t[`${p.from} ${p.to}`] ?? t[`${p.to} ${p.from}`];
    if (f === undefined) return null;
    fare += f - (p.line === 'LN11' && dmrc && [p.from, p.to].includes(SIKANDERPUR) ? 11 : 0);
  }
  return fare;
}
