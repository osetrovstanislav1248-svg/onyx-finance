const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function editOp(id){');
const end = html.indexOf('async function createAccount(){', start);
if (start < 0 || end < 0) throw new Error('Operation editor not found.');
const editor = html.slice(start, end);

function element(value = '') {
  return {
    value, textContent: '', innerHTML: '', open: false, opened: false, closed: false,
    classList: { states: {}, toggle(name, force) { this.states[name] = force; }, add(name) { this.states[name] = true; }, remove(name) { this.states[name] = false; } },
    showModal() { this.open = true; this.opened = true; },
    close() { this.open = false; this.closed = true; },
    setAttribute() { this.open = true; }
  };
}
function runEditor(operation, accounts) {
  const ids = [
    'operationEditTitle','operationEditTransferFields','operationEditRegularFields',
    'operationEditAmount','operationEditReceived','operationEditNote',
    'operationEditCategory','operationEditSubcategory','operationEditKind',
    'operationEditAccount','operationEditDate','operationEditAmountLabel',
    'operationEditReceivedLabel','operationEditReceivedWrap','operationEditDialog',
    'operationEditStatus'
  ];
  const elements = Object.fromEntries(ids.map(id => [id, element()]));
  const context = {
    ops: [operation], accounts, editingOperationId: null,
    $: id => elements[id] || (elements[id] = element()),
    esc: value => String(value ?? ''),
    save: () => true, render: () => {}, renderHistory: () => {},
    window: { ONYXFinanceCore: { toMinorUnits: value => Math.round(Number(value) * 100) } }
  };
  vm.runInNewContext(editor + "\neditOp('op-1');", context);
  return { operation, elements, context };
}

test('regular operation editor opens in-app and loads account, category, date and amount', () => {
  const operation = { id: 'op-1', n: 125.5, kind: 'expense', c: 'Food', sc: 'Market', accountId: 'eur', currency: 'EUR', date: '2026-12-26T12:00:00.000Z' };
  const { elements } = runEditor(operation, [
    { id: 'uah', name: 'UAH cash', currency: 'UAH' },
    { id: 'eur', name: 'EUR card', currency: 'EUR' }
  ]);
  assert.equal(elements.operationEditAmount.value, 125.5);
  assert.equal(elements.operationEditCategory.value, 'Food');
  assert.equal(elements.operationEditSubcategory.value, 'Market');
  assert.equal(elements.operationEditKind.value, 'expense');
  assert.equal(elements.operationEditAccount.value, 'eur');
  assert.equal(elements.operationEditDate.value, '2026-12-26');
  assert.equal(elements.operationEditDialog.opened, true);
  assert.match(elements.operationEditAccount.innerHTML, /EUR card/);
});

test('cross-currency transfer editor loads both amounts and exchange labels', () => {
  const operation = { id: 'op-1', type: 'transfer', sourceAmount: 200, destinationAmount: 5, sourceCurrency: 'UAH', destinationCurrency: 'USD', note: 'Exchange' };
  const { elements } = runEditor(operation, []);
  assert.equal(elements.operationEditAmount.value, 200);
  assert.equal(elements.operationEditReceived.value, 5);
  assert.equal(elements.operationEditNote.value, 'Exchange');
  assert.equal(elements.operationEditAmountLabel.textContent, 'Сума, UAH');
  assert.equal(elements.operationEditReceivedLabel.textContent, 'Зараховано, USD');
  assert.equal(elements.operationEditDialog.opened, true);
});

test('same-currency transfer editor hides the separate received amount', () => {
  const operation = { id: 'op-1', type: 'transfer', sourceAmount: 75, destinationAmount: 75, sourceCurrency: 'UAH', destinationCurrency: 'UAH' };
  const { elements } = runEditor(operation, []);
  assert.equal(elements.operationEditAmount.value, 75);
  assert.equal(elements.operationEditReceived.value, 75);
  assert.equal(elements.operationEditReceivedWrap.classList.states.hidden, true);
  assert.equal(elements.operationEditDialog.opened, true);
});
