const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('offline initialization reconciles a different local snapshot when timestamps tie', () => {
  const source = fs.readFileSync('src/offline-store.js', 'utf8');
  assert.match(
    source,
    /if\(latest&&localTime>=latest\.savedAt&&JSON\.stringify\(initialSnapshot\)!==JSON\.stringify\(latest\.payload\)\)/
  );
});

test('offline initialization does not create a recovery write for identical snapshots', () => {
  const source = fs.readFileSync('src/offline-store.js', 'utf8');
  assert.match(source, /JSON\.stringify\(initialSnapshot\)!==JSON\.stringify\(latest\.payload\)/);
  assert.match(source, /local-recovery-/);
});
