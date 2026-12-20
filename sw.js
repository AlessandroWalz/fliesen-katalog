// Service Worker: hält die App offline verfügbar. Bei jeder neuen Version VERSION erhöhen
// (gleiche Nummer wie in js/main.js), sonst bekommen installierte Geräte die Änderung nicht.
const VERSION = '1.16.0';
const CACHE = 'fliesen-' + VERSION;
const DATEIEN = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/main.js', 'js/db.js', 'js/onedrive.js', 'js/fracht.js', 'js/angebot.js', 'js/etikett.js', 'js/bildpaket.js', 'js/verleih.js', 'js/sprache.js', 'js/sprachfenster.js', 'js/verlegung.js', 'js/verlegung-rechnen.js', 'js/zusatz.js', 'js/merkliste.js', 'js/aehnlich.js', 'js/buero.js', 'js/raum.js', 'js/zubehoer.js', 'js/formteile.js', 'vendor/jspdf.umd.min.js', 'vendor/qrcode.mjs',
  'icons/favicon-64.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/logo-walz.svg', 'icons/logo-walz-weiss.svg', 'icons/hersteller/ariostea.png', 'icons/hersteller/gazzini.png', 'icons/hersteller/keope.png', 'icons/hersteller/mirage.png',
  'static/fonts/IBMPlexSans-400.woff2', 'static/fonts/IBMPlexSans-500.woff2', 'static/fonts/IBMPlexSans-600.woff2', 'static/fonts/IBMPlexSans-700.woff2',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fliesen-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Erst Netz, dann Cache (nur eigene Dateien): Updates kommen sofort an, offline hilft der Cache.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const ziel = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => {
    if (r.ok && req.mode !== 'navigate') { const kopie = r.clone(); caches.open(CACHE).then(c => c.put(req, kopie)); }
    return r;
  }).catch(() => caches.match(ziel, { ignoreSearch: true })));
});
