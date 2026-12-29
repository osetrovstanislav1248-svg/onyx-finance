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

test('Financial Health can return derived fields to automatic OSETR data without clearing manual reserve inputs', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const match = html.match(/function resetHealthInputsToAuto\(\)\{[^\n]*/);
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
  assert.match(status.textContent, /Автоматичні дані OSETR активовано/);
});

test('debt save rolls back in-memory changes when neither local storage nor IndexedDB confirms persistence', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const match = html.match(/async function persistDebtState\(previousDebts\)\{[\s\S]*?\n\}\nasync function submitDebt\(/);
  assert.ok(match, 'expected verified debt persistence helper');
  const source = match[0].replace(/\nasync function submitDebt\($/, '');
  const original = [{ id: 'old', party: 'Existing lender', amount: 100, payments: [] }];
  const context = {
    debts: JSON.parse(JSON.stringify(original)),
    KEY: 'fincontrol_v1',
    currentData: () => ({ debts: context.debts }),
    localStorage: { setItem() { throw new Error('quota exceeded'); }, getItem() { return null; } },
    window: { ONYXOfflineStore: { persist: async () => { throw new Error('IndexedDB unavailable'); } } },
    setStorageStatus() {},
    console: { error() {} }
  };
  vm.runInNewContext(source, context);
  context.debts.unshift({ id: 'new', party: 'New loan', amount: 500, payments: [] });
  const ok = await context.persistDebtState(original);
  assert.equal(ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(context.debts)), original);
});

test('debt save confirms the exact snapshot in local storage before reporting success', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const match = html.match(/async function persistDebtState\(previousDebts\)\{[\s\S]*?\n\}\nasync function submitDebt\(/);
  assert.ok(match, 'expected verified debt persistence helper');
  const source = match[0].replace(/\nasync function submitDebt\($/, '');
  let stored = null;
  const context = {
    debts: [{ id: 'loan-1', party: 'Bank', amount: 1000, payments: [] }],
    KEY: 'fincontrol_v1',
    currentData: () => ({ debts: context.debts }),
    localStorage: { setItem(key, value) { if (key === 'fincontrol_v1') stored = value; }, getItem(key) { return key === 'fincontrol_v1' ? stored : null; } },
    window: {},
    setStorageStatus() {}
  };
  vm.runInNewContext(source, context);
  const ok = await context.persistDebtState([]);
  assert.equal(ok, true);
  assert.deepEqual(JSON.parse(stored).debts, context.debts);
});


test('transaction deletion restores the original record when persistence fails', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const match = html.match(/function removeOp\(id\)\{[\s\S]*?\n\}/);
  assert.ok(match, 'expected guarded transaction deletion');
  const original = [{ id: 'a', n: 10 }, { id: 'b', n: 20 }];
  const context = {
    ops: JSON.parse(JSON.stringify(original)),
    confirm: () => true,
    save: () => false,
    alert() {},
    render() {},
    $: () => null,
    showOperationUndo() {}
  };
  vm.runInNewContext(match[0], context);
  context.removeOp('a');
  assert.deepEqual(JSON.parse(JSON.stringify(context.ops)), original);
});

test('transaction deletion removes only the selected operation after successful persistence', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const match = html.match(/function removeOp\(id\)\{[\s\S]*?\n\}/);
  assert.ok(match, 'expected guarded transaction deletion');
  const original = [{ id: 'a', n: 10 }, { id: 'b', n: 20 }];
  let undo = null;
  const context = {
    ops: JSON.parse(JSON.stringify(original)),
    confirm: () => true,
    save: () => true,
    alert() {},
    render() {},
    $: () => null,
    showOperationUndo: (record, index) => { undo = { record, index }; }
  };
  vm.runInNewContext(match[0], context);
  context.removeOp('a');
  assert.deepEqual(JSON.parse(JSON.stringify(context.ops)), [original[1]]);
  assert.equal(undo.record.id, 'a');
  assert.equal(undo.index, 0);
});
