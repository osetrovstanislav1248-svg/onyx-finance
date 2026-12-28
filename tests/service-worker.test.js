const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createWorker({ fetchImpl, cached = null, shell = null }) {
  const listeners = {};
  const writes = [];
  const context = {
    URL,
    Response,
    Promise,
    Set,
    fetch: fetchImpl,
    self: {
      location: { pathname: '/onyx/', origin: 'https://example.test' },
      addEventListener(name, callback) { listeners[name] = callback; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} }
    },
    caches: {
      open: async () => ({
        put: async (request, response) => writes.push({ request, response }),
        addAll: async () => {},
        match: async () => null
      }),
      match: async request => {
        if (request === '/onyx/' || request?.url === '/onyx/') return shell;
        return cached;
      },
      keys: async () => [],
      delete: async () => true
    }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('sw.js', 'utf8'), context);
  return { context, listeners, writes };
}

test('network-first navigation uses the cached app shell after an HTTP 5xx response', async () => {
  const cachedApp = { source: 'cached-app-shell' };
  const { context } = createWorker({
    fetchImpl: async () => ({ ok: false, status: 503 }),
    shell: cachedApp
  });
  const result = await vm.runInContext(
    "networkFirst({ url: 'https://example.test/onyx/', method: 'GET' }, '/onyx/')",
    context
  );
  assert.equal(result, cachedApp);
});

test('network-first request uses its cached response when the network is unavailable', async () => {
  const cachedPage = { source: 'last-known-good-page' };
  const { context } = createWorker({
    fetchImpl: async () => { throw new Error('offline'); },
    cached: cachedPage
  });
  const result = await vm.runInContext(
    "networkFirst({ url: 'https://example.test/onyx/history', method: 'GET' })",
    context
  );
  assert.equal(result, cachedPage);
});

test('network-first request caches a successful fresh response', async () => {
  const fresh = { ok: true, clone() { return { cached: true }; } };
  const request = { url: 'https://example.test/onyx/history', method: 'GET' };
  const { context, writes } = createWorker({ fetchImpl: async () => fresh });
  const result = await vm.runInContext('networkFirst(request)', Object.assign(context, { request }));
  assert.equal(result, fresh);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].request, request);
  assert.deepEqual(writes[0].response, { cached: true });
});
