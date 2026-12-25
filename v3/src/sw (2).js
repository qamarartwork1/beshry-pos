/* بشري كاشير — service worker: التطبيق يفتح ويبيع والنت مقطوع */
var VERSION = 'bsh-pos-v3.0.1';
var SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './catalog.js', './db.js', './barcode.js', './escpos.js', './core.js',
  './pos.js', './inventory.js', './ops.js', './reports.js', './closing.js', './boot.js',
  './assets/sprite.webp', './assets/eagle.png',
  './assets/icon-192.png', './assets/icon-512.png', './assets/icon-maskable-512.png',
  './assets/readex-ar.woff2', './assets/readex-lat.woff2'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { if (k !== VERSION) return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return; // Supabase وغيره: سيبها للشبكة

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (r) {
        var copy = r.clone();
        caches.open(VERSION).then(function (c) { c.put('./index.html', copy); });
        return r;
      }).catch(function () { return caches.match('./index.html'); })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) {
        fetch(req).then(function (r) {
          if (r && r.ok) caches.open(VERSION).then(function (c) { c.put(req, r.clone()); });
        }).catch(function () { });
        return hit;
      }
      return fetch(req).then(function (r) {
        if (r && r.ok && (r.type === 'basic' || r.type === 'default')) {
          var copy = r.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return r;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});

self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
});
