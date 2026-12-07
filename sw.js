// Offline support. Bump VERSION whenever files change so phones pick up the new game.
// Pages are fetched network-first (fresh when online, cached when offline); everything else
// is served from the cache and refreshed in the background.
const VERSION = 'slog-v11';
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/main.js', './js/game.js', './js/config.js', './js/util.js', './js/save.js', './js/audio.js',
  './js/data/teams.js',
  './js/engine/innings.js', './js/engine/field.js', './js/engine/sim.js', './js/engine/delivery.js',
  './js/render/view.js', './js/render/rig.js', './js/render/batter.js', './js/render/shot-tracks.js', './js/render/stadium.js', './js/render/match-view.js', './js/render/field-view.js',
  './js/sc2/zip.js', './js/sc2/store.js', './js/sc2/importer.js', './js/sc2/assets.js', './js/sc2/spine.js', './js/sc2/scene.js', './js/sc2/match.js', './js/sc2/ui.js',
  './js/ui/hud.js', './js/ui/screens.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => { caches.open(VERSION).then(c => c.put('./index.html', res.clone())); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req);
    const fresh = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || fresh;
  }));
});
