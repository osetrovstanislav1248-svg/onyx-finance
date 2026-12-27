const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('main application inline JavaScript parses without syntax errors', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
  assert.ok(scripts.length, 'expected an inline application script');
  assert.doesNotThrow(() => new vm.Script(scripts[scripts.length - 1][1]));
});

test('backup restore awaits durable mirror verification before reporting success', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const start = html.indexOf('async function restoreBackup()');
  const end = html.indexOf('\\n\\nconst WDEF', start);
  assert.ok(start >= 0 && end > start, 'expected transactional restore function');
  const restore = html.slice(start, end);
  assert.ok(restore.includes('await window.ONYXOfflineStore.persist('));
  assert.ok(restore.includes('await window.ONYXOfflineStore.readLatest()'));
  assert.ok(restore.includes('ONYXBackup.create(previous'));
  assert.ok(restore.includes('hydrateRuntimeFromSnapshot(previous)'));
  assert.ok(restore.includes('RESTORE · VERIFIED'));
});
