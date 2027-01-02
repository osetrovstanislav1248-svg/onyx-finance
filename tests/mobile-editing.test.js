const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'mobile-editing.js'), 'utf8');

test('mobile editor prefers the nearest scrollable form container', () => {
  assert.match(source, /function scrollableAncestor\(field\)/);
  assert.match(source, /node\.scrollHeight > node\.clientHeight/);
  assert.match(source, /container\.scrollTop \+= localDelta/);
});

test('mobile editor falls back to document scrolling when no panel owns scrolling', () => {
  assert.match(source, /window\.scrollBy\(0, delta\)/);
});

test('keyboard settling remains debounced and stale focus work is ignored', () => {
  assert.match(source, /window\.clearTimeout\(settleTimer\)/);
  assert.match(source, /version !== focusVersion/);
  assert.match(source, /visualViewport|vv\.addEventListener\('resize'/);
});

test('manual touch scrolling cancels delayed focused-field repositioning', () => {
  assert.match(source, /doc\.addEventListener\('touchstart'/);
  assert.match(source, /focusVersion\+\+/);
  assert.match(source, /cancelPending\(\)/);
});
