// Offline: the page, its code and data come from the network while there is one, and from what was
// kept from the last visit when there is not. OpenFreeMap's tiles, fonts and sprites carry a version
// in their address (or never change), so they come from what was kept first, up to MAX_KEPT of them,
// oldest out first; its TileJSON, which names the current version, is treated like the page.
const PAGE = 'dtm-page-v1', KEPT = 'dtm-tiles-v1', MAX_KEPT = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k !== PAGE && k !== KEPT).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET') return;
  if (url.origin === location.origin || url.href === 'https://tiles.openfreemap.org/planet') e.respondWith(fresh(r));
  else if (url.host === 'tiles.openfreemap.org') e.respondWith(kept(r));
});

// The network's answer, kept for next time; what was kept when the network fails.
async function fresh(r) {
  const cache = await caches.open(PAGE);
  try {
    const res = await fetch(r, { cache: 'no-cache' });  // asks the server every time (a 304 when unchanged), so an edit is never hidden behind the browser's own cache
    if (res.ok) await cache.put(r, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(r);
    if (hit) return hit;
    throw err;
  }
}

let puts = 0;
async function kept(r) {
  const cache = await caches.open(KEPT), hit = await cache.match(r);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) {
    await cache.put(r, res.clone());
    if (++puts % 200 === 0) {  // now and then, not on every tile
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_KEPT)).map(k => cache.delete(k)));
    }
  }
  return res;
}
