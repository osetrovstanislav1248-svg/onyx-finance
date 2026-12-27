const CACHE_NAME = 'onyx-finance-v87';
const BASE_PATH = new URL('./', self.location).pathname;
const APP_SHELL = [
  BASE_PATH,
  BASE_PATH + 'index.html',
  BASE_PATH + 'manifest.webmanifest',
  BASE_PATH + 'icon.svg',
  BASE_PATH + 'src/offline-store.js',
  BASE_PATH + 'src/backup.js',
  BASE_PATH + 'src/goals.js',
  BASE_PATH + 'src/finance-core.js',
  BASE_PATH + 'src/data-integrity.js',
  BASE_PATH + 'src/operation-guards.js',
  BASE_PATH + 'src/budgets.js',
  BASE_PATH + 'src/cashflow.js',
  BASE_PATH + 'src/analytics.js',
  BASE_PATH + 'src/debts.js',
  BASE_PATH + 'src/wishlist.js',
  BASE_PATH + 'src/investments.js',
  BASE_PATH + 'src/reconciliation.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('onyx-finance-') && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Keep application scripts fresh: stale cached JS can mismatch a newer index.html.
  if (url.pathname.endsWith('.js')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(BASE_PATH, copy));
          }
          return response;
        })
        .catch(() => caches.match(BASE_PATH).then(cached => cached || caches.match(BASE_PATH + 'index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
