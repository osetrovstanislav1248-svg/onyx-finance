const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function buildMonthlyShareReport(){');
const end = html.indexOf('function prepareMonthlyShare(){', start);
if (start < 0 || end < 0) throw new Error('Monthly share report builder not found.');
const builder = html.slice(start, end);

function makeReport(ops, accounts = []) {
  const calls = [];
  const context = {
    ops,
    accounts,
    currencyTotals(items) {
      calls.push(items);
      if (!items.length) return '0';
      return items.map(x => x.currency + ' ' + x.amount).join(' · ');
    }
  };
  vm.runInNewContext(builder + '\nthis.report = buildMonthlyShareReport();', context);
  return { report: context.report, calls };
}

test('monthly share report includes only aggregate income and expenses', () => {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), 10, 12).toISOString();
  const ops = [
    { id: 'private-income-id', kind: 'income', n: 1000, currency: 'UAH', accountId: 'salary-account', c: 'Private salary', note: 'secret income note', date },
    { id: 'private-expense-id', kind: 'expense', n: 250, currency: 'UAH', accountId: 'private-card', c: 'Medical', note: 'secret expense note', date },
    { id: 'private-transfer-id', type: 'transfer', sourceAmount: 9000, destinationAmount: 220, sourceCurrency: 'UAH', destinationCurrency: 'USD', from: 'a', to: 'b', note: 'private transfer', date }
  ];
  const result = makeReport(ops, [{ id: 'salary-account', name: 'Private account' }]);
  assert.match(result.report, /Доходи: UAH 1000/);
  assert.match(result.report, /Витрати: UAH 250/);
  assert.equal(result.calls.length, 2);
  assert.deepEqual(result.calls[0].map(x => x.amount), [1000]);
  assert.deepEqual(result.calls[1].map(x => x.amount), [250]);
  for (const secret of ['private-income-id', 'private-expense-id', 'private-transfer-id', 'Private account', 'Private salary', 'Medical', 'secret income note', 'secret expense note', 'private transfer', '9000', '220']) {
    assert.equal(result.report.includes(secret), false, 'Report must not reveal ' + secret);
  }
});

test('monthly share report preserves each transaction currency in aggregate totals', () => {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), 5, 12).toISOString();
  const result = makeReport([
    { kind: 'income', n: 100, currency: 'USD', accountId: 'usd', date },
    { kind: 'income', n: 200, currency: 'UAH', accountId: 'uah', date },
    { kind: 'expense', n: 50, currency: 'EUR', accountId: 'eur', date }
  ]);
  assert.deepEqual(result.calls[0].map(x => x.currency), ['USD', 'UAH']);
  assert.deepEqual(result.calls[1].map(x => x.currency), ['EUR']);
});
