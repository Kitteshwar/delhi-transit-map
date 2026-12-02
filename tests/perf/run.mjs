// A performance budget that means the same on any machine, at a few fixed views:
// - per frame, the WebGL draw calls the page makes and the triangles it draws, the main cost on a
//   phone's GPU: counted with the clock paused at a set time, so they change only when the code does;
// - the script time of the page's own work with the CPU slowed SLOW times, the main-thread cost:
//   `frame` in index.html (placing the trains, crowds, the card) and the 3D layer's render
//   (culling, filling the instanced meshes), each the median over the frames that did any, while
//   the trains run at 1x for SECONDS.
// Frames per second are not measured: on a machine without a GPU they say nothing about a phone.
// The basemap's tiles are empty and there is no weather, as in tests/visual/run.mjs. Fails when a
// measure goes over tests/perf/budget.json.
//   node tests/perf/run.mjs            measure against the budget
//   node tests/perf/run.mjs --update   set the budget from this run, with HEADROOM
// PLAYWRIGHT_CORE names playwright-core if it is not installed here; CHROME a browser to run.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const BUDGET = new URL('./budget.json', import.meta.url), update = process.argv.includes('--update');
const SLOW = 4, SECONDS = 15, T = 8 * 3600 + 30 * 60;
// Counts are exact; times differ from machine to machine and run to run.
const HEADROOM = { calls: 1.05, triangles: 1.05, frameMs: 2, renderMs: 2 };
const WIDE = { viewport: { width: 1200, height: 800 } }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const VIEWS = [
  { name: 'network', ...WIDE, at: '77.15,28.6,10.2,45,0' },
  { name: 'rajiv-chowk', ...WIDE, at: '77.2190,28.6330,16.2,60,30' },
  { name: 'phone-3d', ...PHONE, at: '77.2190,28.6330,16.2,60,30' },
];

// In the page before it runs: count draw calls and triangles per screen refresh, and time the page's
// `frame`. The 3D layer's render is timed once the map has it (see below).
function instrument() {
  const s = window.__perf = { frames: [], cur: null, batch: -1 };
  s.open = () => (s.cur ||= { calls: 0, triangles: 0, frameMs: 0, renderMs: 0 });
  const tris = (mode, n, k = 1) => (mode === 4 ? Math.floor(n / 3) : mode === 5 || mode === 6 ? Math.max(n - 2, 0) : 0) * k;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext].filter(Boolean)) {
    const p = C.prototype, wrap = (name, count) => { const f = p[name]; if (f) p[name] = function (...a) { const c = s.open(); c.calls++; c.triangles += count(a); return f.apply(this, a); }; };
    wrap('drawArrays', ([m, , n]) => tris(m, n));
    wrap('drawElements', ([m, n]) => tris(m, n));
    wrap('drawArraysInstanced', ([m, , n, k]) => tris(m, n, k));
    wrap('drawElementsInstanced', ([m, n, , , k]) => tris(m, n, k));
  }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(now => {
    if (now !== s.batch) { if (s.cur) s.frames.push(s.cur); s.cur = null; s.batch = now; }  // a new screen refresh
    if (cb.name !== 'frame') return cb(now);
    const t0 = performance.now();
    try { return cb(now); } finally { s.open().frameMs += performance.now() - t0; }
  });
}

const median = xs => { const v = [...xs].sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0; };
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const budget = existsSync(BUDGET) ? JSON.parse(readFileSync(BUDGET, 'utf8')) : {}, next = {};
let over = 0;
for (const { name, at, ...device } of VIEWS) {
  // Not reduced motion: that pauses the trains.
  const ctx = await browser.newContext({ ...device, colorScheme: 'light', serviceWorkers: 'block' });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await page.addInitScript(instrument);
  await page.route(/^https:\/\/api\.open-meteo\.com\//, r => r.abort());
  await page.route(/^https:\/\/tiles\.openfreemap\.org\/planet\//, r => r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
  await page.goto(`http://127.0.0.1:8765/web/#t=08:30&d=weekday&at=${at}`);
  await page.waitForFunction(() => document.getElementById('total').textContent !== '\u2013', null, { timeout: 180000 });
  await page.waitForTimeout(8000);  // 3D built, credits folded
  await page.evaluate(() => {  // time the 3D layer's render too
    const layer = window.map.getLayer('trains3d').implementation, render = layer.render.bind(layer), s = window.__perf;
    layer.render = (...a) => { const t0 = performance.now(); try { return render(...a); } finally { s.open().renderMs += performance.now() - t0; } };
  });
  // Running, on a slow CPU: the script times.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  await page.evaluate(() => { window.__perf.frames = []; });
  await page.waitForTimeout(SECONDS * 1000);
  const run = await page.evaluate(() => window.__perf.frames);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // Paused at the set time, drawn again a few times: the counts.
  await page.evaluate(t => {
    document.getElementById('play').click();
    const sl = document.getElementById('slider');
    sl.value = t; sl.dispatchEvent(new Event('input'));
  }, T);
  await page.waitForTimeout(3000);
  const still = await page.evaluate(() => new Promise(done => {
    const s = window.__perf; s.frames = [];
    const again = n => { window.map.triggerRepaint(); if (n) requestAnimationFrame(() => again(n - 1)); else setTimeout(() => done(s.frames.filter(f => f.calls)), 1500); };
    again(4);
  }));
  const worked = k => run.map(f => f[k]).filter(ms => ms > 0.5);
  const last = still[still.length - 1] || { calls: 0, triangles: 0 };
  const got = { calls: last.calls, triangles: last.triangles, frameMs: +median(worked('frameMs')).toFixed(1), renderMs: +median(worked('renderMs')).toFixed(1) };
  next[name] = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, k.endsWith('Ms') ? +(v * HEADROOM[k]).toFixed(1) : Math.ceil(v * HEADROOM[k])]));
  const limit = budget[name] || {}, bad = Object.keys(got).filter(k => limit[k] !== undefined && got[k] > limit[k]);
  if (!still.length) { bad.push('nothing drawn'); }
  if (!update) over += bad.length;
  console.log(`${name}: ${Object.entries(got).map(([k, v]) => `${k} ${v}${limit[k] !== undefined ? ` (budget ${limit[k]})` : ''}`).join(', ')}`
    + ` [${worked('frameMs').length} and ${worked('renderMs').length} of ${run.length} frames timed]` + (bad.length && !update ? `  <- over: ${bad.join(', ')}` : ''));
  await ctx.close();
}
await browser.close();
if (update) writeFileSync(BUDGET, JSON.stringify({ note: `see tests/perf/run.mjs: counts per frame paused at 08:30, script ms per frame at ${SLOW}x slower CPU, with its headroom`, ...next }, null, 1) + '\n');
process.exit(over ? 1 : 0);
