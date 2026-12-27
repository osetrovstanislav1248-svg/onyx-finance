const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('main application inline JavaScript parses without syntax errors', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length, 'expected an inline application script');
  assert.doesNotThrow(() => new vm.Script(scripts[scripts.length - 1][1]));
});

test('backup restore awaits durable mirror verification before reporting success', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const start = html.indexOf('async function restoreBackup()');
  const end = html.indexOf('\n\nconst WDEF', start);
  assert.ok(start >= 0 && end > start, 'expected transactional restore function');
  const restore = html.slice(start, end);
  assert.ok(restore.includes('await window.ONYXOfflineStore.persist('));
  assert.ok(restore.includes('await window.ONYXOfflineStore.readLatest()'));
  assert.ok(restore.includes('ONYXBackup.create(previous'));
  assert.ok(restore.includes('hydrateRuntimeFromSnapshot(previous)'));
  assert.ok(restore.includes('RESTORE · VERIFIED'));
});

test('Financial Health can return derived fields to automatic ONYX data without clearing manual reserve inputs', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const match = html.match(/function resetHealthInputsToAuto\\(\\)\\{[^\\n]*/);
  assert.ok(match, 'expected automatic Financial Health reset action');
  const settings = { financialHealth: { reserve: 5000, essential: 1000, income: 3000, expense: 2500, payable: 800, groups: [70, 30], months: [{ income: 1, expense: 0 }] } };
  let saved = 0, rendered = 0;
  const status = { textContent: '' };
  const context = { settings, save: () => { saved++; return true; }, renderHealth: () => { rendered++; }, $: () => status };
  vm.runInNewContext(match[0], context);
  context.resetHealthInputsToAuto();
  assert.deepEqual(Object.keys(settings.financialHealth).sort(), ['essential', 'reserve']);
  assert.equal(settings.financialHealth.reserve, 5000);
  assert.equal(settings.financialHealth.essential, 1000);
  assert.equal(saved, 1);
  assert.equal(rendered, 1);
  assert.match(status.textContent, /Автоматичні дані ONYX активовано/);
});
