const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('service worker cache version uses a monotonically increasing numeric suffix', () => {
  const source = fs.readFileSync('sw.js', 'utf8');
  const match = source.match(/const CACHE_NAME = '([^']+)'/);
  assert.ok(match, 'cache version must be declared');
  assert.match(match[1], /^osetr-app-v\d+$/);
  assert.ok(Number(match[1].match(/v(\d+)$/)[1]) > 177, 'cache version must be newer than the previous shell');
});

test('every precached application shell resource exists', () => {
  const source = fs.readFileSync('sw.js', 'utf8');
  const shell = source.match(/const APP_SHELL = \[([\s\S]*?)\n\];/);
  assert.ok(shell, 'APP_SHELL must be declared');
  const resources = [...shell[1].matchAll(/BASE_PATH(?: \+ '([^']+)')?/g)]
    .map(match => match[1] || '');
  assert.ok(resources.length > 0, 'app shell must not be empty');
  for (const resource of resources) {
    const file = resource ? path.join(process.cwd(), resource) : 'index.html';
    assert.ok(fs.existsSync(file), 'missing precached shell resource: ' + file);
  }
});

test('unknown same-origin requests are network-only and never cached', () => {
  const source = fs.readFileSync('sw.js', 'utf8');
  assert.match(source, /event\.respondWith\(fetch\(request\)\);/);
  assert.doesNotMatch(source, /event\.respondWith\(networkFirst\(request\)\);/);
});
