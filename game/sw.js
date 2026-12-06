// sw.js: offline play. The GitHub Pages workflow stamps VERSION with the
// commit, BUILT with the build time, and fills FILES with everything in the
// game folder, so each deploy caches a fresh copy. Unstamped (local) copies
// cache as they go.
// Updates: a new worker installs its copy in the background, then WAITS (no
// skipWaiting on install), so a game in progress never changes under the
// player. The page (src/pwa.js) offers "Update ready: Restart" on a calm
// screen and posts SKIP_WAITING when it's tapped; it asks VERSION for
// Settings > App's version line.
'use strict';
const VERSION = '__BUILD__';
const BUILT = '__BUILT__';
const FILES = [/*__FILES__*/];
const PREFIX = 'down-with-the-dead-';            // replace with the game's slug
const CACHE = PREFIX + VERSION;

// Install: the page registers this worker only once the game is up and floor
// 1's sounds are in (src/pwa.js), so most files are already in the browser's
// HTTP cache.
// - First install (no older copy here): every file through the HTTP cache, so
//   what the page downloaded is reused and only the rest is fetched.
// - An update (an older down-with-the-dead- copy): each file is asked for with
//   the old copy's ETag / Last-Modified. 304: unchanged, the old copy goes
//   into the new cache. Anything else comes fresh from the server (never the
//   HTTP cache), so a new version can't mix in an old file.
// Any file that can't be fetched fails the install, and the half-filled new
// cache is deleted (as cache.addAll did).
const AT_ONCE = 6;
async function fill() {
  const olds = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE).reverse(); // the newest first
  const oldCaches = await Promise.all(olds.map(k => caches.open(k)));
  const cache = await caches.open(CACHE);
  const one = async url => {
    let prev = null;
    for (const c of oldCaches) if ((prev = await c.match(url))) break;
    const tag = prev && prev.headers.get('ETag'), mod = prev && prev.headers.get('Last-Modified');
    let res;
    if (tag || mod) {
      const headers = tag ? { 'If-None-Match': tag } : { 'If-Modified-Since': mod };
      res = await fetch(url, { headers, cache: 'no-store' });
      if (res.status === 304) return cache.put(url, prev);
    } else res = await fetch(url, { cache: olds.length ? 'no-cache' : 'default' });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return cache.put(url, res);
  };
  const list = ['./', ...FILES];
  let next = 0, stop = false;
  const worker = async () => { try { while (next < list.length && !stop) await one(list[next++]); } catch (e) { stop = true; throw e; } };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

self.addEventListener('install', event => {
  event.waitUntil(fill().catch(async e => { await caches.delete(CACHE); throw e; }));
});

self.addEventListener('message', event => {
  const m = event.data || {};
  if (m.type === 'SKIP_WAITING') self.skipWaiting();
  else if (m.type === 'VERSION' && event.ports[0]) event.ports[0].postMessage({ version: VERSION, built: BUILT });
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const key = req.mode === 'navigate' ? './' : req;
  event.respondWith(caches.open(CACHE).then(cache =>
    cache.match(key, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    }))));
});
