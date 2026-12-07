// Service Worker: hält die App offline verfügbar. Bei jeder neuen Version VERSION erhöhen
// (gleiche Nummer wie in js/main.js), sonst bekommen installierte Geräte die Änderung nicht.
const VERSION = '1.0.1';
const CACHE = 'fliesen-' + VERSION;
const DATEIEN = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/main.js', 'js/db.js', 'js/onedrive.js', 'js/fracht.js', 'js/angebot.js', 'vendor/jspdf.umd.min.js',
  'icons/favicon-64.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/logo-walz.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fliesen-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Erst Cache, dann Netz (nur eigene Dateien). Seitenaufrufe bekommen index.html aus dem Cache.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(caches.match('index.html', { ignoreSearch: true }).then(r => r || fetch(req))); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
