const CACHE_NAME = 'ai-trading-analyst-v5-clean-cache-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './src/core/config.js',
  './src/core/storage.js',
  './src/engines/technical.js',
  './src/engines/news_calendar.js',
  './src/engines/risk_execution.js',
  './src/engines/scanner.js',
  './src/engines/backtest_report.js',
  './src/ui/app.js',
  './src/ui/style.css',
  './src/tests/test_suite.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    event.respondWith(
      fetch(event.request).catch(() => new Response(JSON.stringify({ offline: true }), {
        headers: { 'Content-Type': 'application/json' }
      }))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
