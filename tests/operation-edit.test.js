const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function editOp(id){');
const end = html.indexOf('function createAccount(){', start);
if (start < 0 || end < 0) throw new Error('Operation editor not found.');
const editor = html.slice(start, end);

function runEditor(operation, answers, accounts) {
  const prompts = [...answers];
  const context = {
    ops: [operation],
    accounts,
    prompt: () => prompts.shift() ?? null,
    alert: message => { throw new Error(message); },
    save: () => true,
    render: () => {},
    renderHistory: () => {},
    window: { ONYXFinanceCore: { toMinorUnits: value => Math.round(Number(value) * 100) } }
  };
  vm.runInNewContext(editor + "\neditOp('op-1');", context);
  return operation;
}

test('editing an operation on another currency account updates currency and minor units', () => {
  const operation = { id: 'op-1', n: 10, amountMinor: 1000, kind: 'expense', k: 'expense', c: 'Food', sc: '', accountId: 'uah', currency: 'UAH' };
  const result = runEditor(operation, ['125.50', 'Groceries', 'Market', 'expense', 'eur'], [
    { id: 'uah', name: 'UAH cash', currency: 'UAH' },
    { id: 'eur', name: 'EUR card', currency: 'EUR' }
  ]);
  assert.equal(result.n, 125.5);
  assert.equal(result.amountMinor, 12550);
  assert.equal(result.currency, 'EUR');
  assert.equal(result.accountId, 'eur');
  assert.equal(result.c, 'Groceries');
  assert.equal(result.sc, 'Market');
});

test('editing a cross-currency transfer updates both minor-unit amounts and exchange rate', () => {
  const operation = { id: 'op-1', type: 'transfer', amount: 100, n: 100, sourceAmount: 100, destinationAmount: 2.5, amountMinor: 10000, sourceCurrency: 'UAH', destinationCurrency: 'USD', note: '' };
  const result = runEditor(operation, ['200', '5', 'Exchange'], []);
  assert.equal(result.sourceAmount, 200);
  assert.equal(result.destinationAmount, 5);
  assert.equal(result.amountMinor, 20000);
  assert.equal(result.sourceAmountMinor, 20000);
  assert.equal(result.destinationAmountMinor, 500);
  assert.equal(result.exchangeRate, 0.025);
  assert.equal(result.note, 'Exchange');
});

test('editing a same-currency transfer keeps equal amounts', () => {
  const operation = { id: 'op-1', type: 'transfer', amount: 100, n: 100, sourceAmount: 100, destinationAmount: 100, sourceCurrency: 'UAH', destinationCurrency: 'UAH', note: '' };
  const result = runEditor(operation, ['75', 'Cash move'], []);
  assert.equal(result.sourceAmount, 75);
  assert.equal(result.destinationAmount, 75);
  assert.equal(result.sourceAmountMinor, 7500);
  assert.equal(result.destinationAmountMinor, 7500);
});
