const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function editOp(id){');
const end = html.indexOf('function createAccount(){', start);
assert.ok(start >= 0 && end > start, 'operation editor functions should exist');
const editor = html.slice(start, end);

test('operation editor uses an in-app dialog rather than browser prompts', () => {
  assert.match(html, /<dialog id="operationEditDialog"/);
  assert.match(editor, /showModal\(\)/);
  assert.doesNotMatch(editor, /prompt\(/);
});

test('operation editor exposes date, category, account and transfer amount fields', () => {
  for (const id of ['operationEditDate', 'operationEditCategory', 'operationEditAccount', 'operationEditReceived', 'operationEditNote']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(editor, /sourceAmountMinor/);
  assert.match(editor, /destinationAmountMinor/);
});

test('operation editor persists changes before closing and rerendering', () => {
  assert.match(editor, /async function saveOperationEdit\(\)/);
  assert.match(editor, /await persistVerifiedSnapshot\('ops',x\.id\)/);
  assert.match(editor, /Object\.assign\(x,before\)/);
  assert.match(editor, /closeOperationEdit\(\);render\(\);renderHistory\(\)/);
});
