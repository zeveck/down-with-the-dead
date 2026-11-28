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

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(['./', ...FILES].map(url => new Request(url, { cache: 'reload' })))));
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
