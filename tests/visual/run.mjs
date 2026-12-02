// Screenshots of a few fixed views against tests/visual/<name>.png, failing when more than MAX_OFF of
// the pixels differ by more than TOLERANCE in a colour channel. The map's own drawing only: the
// basemap's tiles and the weather are not fetched (both change by themselves), the clock is paused at
// a set time and motion is reduced. Needs the page served on 127.0.0.1:8765 (see README).
//   node tests/visual/run.mjs            compare; the shots and their differences go to tests/visual/out/
//   node tests/visual/run.mjs --update   take new reference shots
// PLAYWRIGHT_CORE names playwright-core if it is not installed here; CHROME a browser to run.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const DIR = new URL('./', import.meta.url), OUT = new URL('./out/', import.meta.url);
const TOLERANCE = 48, MAX_OFF = 0.01, update = process.argv.includes('--update');
const WIDE = { viewport: { width: 1200, height: 800 } }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const VIEWS = [
  { name: 'network', ...WIDE, at: '77.15,28.6,10.2,45,0', t: 8 * 3600 + 30 * 60 },
  { name: 'rajiv-chowk', ...WIDE, at: '77.2190,28.6330,16.2,60,30', t: 8 * 3600 + 30 * 60 },
  { name: 'night', ...WIDE, at: '77.2190,28.6330,14.5,50,0', t: 22 * 3600 + 30 * 60 },
  { name: 'phone', ...PHONE, at: '77.15,28.6,10.2,45,0', t: 8 * 3600 + 30 * 60 },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
mkdirSync(OUT, { recursive: true });
let failed = 0;
for (const { name, at, t, ...device } of VIEWS) {
  const ctx = await browser.newContext({ ...device, colorScheme: 'light', reducedMotion: 'reduce', serviceWorkers: 'block' });  // or sw.js would fetch the tiles past page.route
  const page = await ctx.newPage();
  await page.route(/^https:\/\/api\.open-meteo\.com\//, r => r.abort());
  await page.route(/^https:\/\/tiles\.openfreemap\.org\/planet\//, r => r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));  // empty tiles: the map waits for its tiles before it says it has loaded
  await page.goto(`http://127.0.0.1:8765/web/#d=weekday&at=${at}`);
  await page.waitForFunction(() => document.getElementById('total').textContent !== '\u2013', null, { timeout: 180000 });
  await page.addStyleTag({ content: '#fps { visibility: hidden !important; }' });
  await page.evaluate(t => {  // pause, then the set time
    document.getElementById('play').click();
    const s = document.getElementById('slider');
    s.value = t; s.dispatchEvent(new Event('input'));
  }, t);
  await page.waitForTimeout(8000);  // trains placed, 3D built, credits folded
  const shot = await page.screenshot();
  const ref = new URL(`${name}.png`, DIR);
  if (update || !existsSync(ref)) {
    writeFileSync(ref, shot);
    console.log(`${name}: reference taken`);
  } else {
    const url = b => `data:image/png;base64,${b.toString('base64')}`;
    const { off, diff } = await page.evaluate(async ([a, b, tol]) => {
      const img = src => new Promise((ok, no) => Object.assign(new Image(), { onload() { ok(this); }, onerror: no, src }));
      const [x, y] = await Promise.all([img(a), img(b)]);
      const c = Object.assign(document.createElement('canvas'), { width: x.width, height: x.height }), g = c.getContext('2d');
      if (y.width !== x.width || y.height !== x.height) return { off: 1, diff: null };
      const pixels = im => { g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
      const p = pixels(x).data, q = pixels(y), d = q.data;
      let n = 0;
      for (let i = 0; i < p.length; i += 4) {
        const bad = Math.max(Math.abs(p[i] - d[i]), Math.abs(p[i + 1] - d[i + 1]), Math.abs(p[i + 2] - d[i + 2])) > tol;
        n += bad;
        if (bad) d.set([255, 0, 0, 255], i); else d[i + 3] = 40;
      }
      g.putImageData(q, 0, 0);
      return { off: n / (p.length / 4), diff: c.toDataURL() };
    }, [url(readFileSync(ref)), url(shot), TOLERANCE]);
    const bad = off > MAX_OFF;
    failed += bad;
    writeFileSync(new URL(`${name}.png`, OUT), shot);
    if (diff) writeFileSync(new URL(`${name}.diff.png`, OUT), Buffer.from(diff.split(',')[1], 'base64'));
    console.log(`${name}: ${(off * 100).toFixed(2)}% of pixels differ${bad ? ` (over ${MAX_OFF * 100}%)` : ''}`);
  }
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
