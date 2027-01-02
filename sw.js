/* OSETR Finance — installable, local-first offline application shell. */
const CACHE_NAME = 'osetr-app-v191';
const BASE_PATH = new URL('./', self.location).pathname;
const APP_SHELL = [
  BASE_PATH,
  BASE_PATH + 'index.html',
  BASE_PATH + 'bank.html',
  BASE_PATH + 'manifest.webmanifest',
  BASE_PATH + 'icon.svg',
  BASE_PATH + 'src/offline-store.js',
  BASE_PATH + 'src/cloud-sync.js',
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
  BASE_PATH + 'src/reconciliation.js',
  BASE_PATH + 'src/bank-import.js',
  BASE_PATH + 'src/bank-ledger-adapter.js',
  BASE_PATH + 'src/bank-statement-csv.js',
  BASE_PATH + 'src/monobank-client.js',
  BASE_PATH + 'src/supabase-auth-lite.js',
  BASE_PATH + 'src/simulator.js',
  BASE_PATH + 'src/mobile-editing.js',
  BASE_PATH + 'src/preview-scheduler.js'
];
const SHELL_PATHS = new Set(APP_SHELL.map(path => new URL(path, self.location.origin).pathname));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Install is atomic from the user's perspective: do not activate a partial shell.
    await cache.addAll(APP_SHELL);
    const missing = [];
    for (const path of APP_SHELL) {
      if (!await cache.match(path)) missing.push(path);
    }
    if (missing.length) throw new Error('OSETR app shell incomplete: ' + missing.join(', '));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => (key.startsWith('onyx-finance-') || key.startsWith('osetr-app-')) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cachedFallback(request, fallback) {
  const cached = await caches.match(request);
  if (cached) return cached;
  if (fallback) {
    const shell = await caches.match(fallback);
    if (shell) return shell;
  }
  return null;
}

async function networkFirst(request, fallback) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
      return response;
    }

    // A captive portal, proxy error, or temporary server failure is not useful
    // to an installed user when a previously working copy is already available.
    const cached = await cachedFallback(request, fallback);
    return cached || response;
  } catch (error) {
    const cached = await cachedFallback(request, fallback);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, BASE_PATH)
      .catch(async () => (await caches.match(BASE_PATH + 'index.html')) || Response.error()));
    return;
  }

  // Application code and shell files are cache-first. They are all precached at install,
  // so a cold offline launch never depends on a successful network request for JS.
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      return networkFirst(request);
    })());
    return;
  }

  // Dynamic same-origin GETs (if added later) prefer fresh data, but can fall back
  // to the last successful response while offline.
  event.respondWith(networkFirst(request));
});
