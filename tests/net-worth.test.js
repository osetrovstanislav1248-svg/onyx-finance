const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function netWorthBreakdown(){');
const end = html.indexOf('function portfolioValueUSD(){', start);
if (start < 0 || end < 0) throw new Error('Net Worth calculator not found in index.html.');
const calculator = html.slice(start, end);

function calculate(overrides = {}) {
  const context = {
    accounts: [{ id: 'cash', name: 'Cash', currency: 'UAH' }],
    assets: [],
    debts: [],
    settings: { ratesToUSD: { USD: 1, UAH: 0.025, EUR: 1.08 } },
    accountBalance: () => 0,
    cryptoPortfolio: () => ({ holdings: [], totalValueUSD: 0 }),
    window: { ONYXDebts: { outstanding: debt => debt.remaining } },
    ...overrides
  };
  vm.runInNewContext(calculator + '\nnetWorthBreakdown();', context);
  return vm.runInNewContext('netWorthBreakdown();', context);
}

test('linked manual assets are excluded from net worth to prevent double counting', () => {
  const result = calculate({
    accounts: [{ id: 'deposit', name: 'Deposit account', currency: 'USD' }],
    assets: [
      { name: 'Deposit certificate', value: 1000, currency: 'USD', linkedAccountId: 'deposit' },
      { name: 'Car', value: 2000, currency: 'USD' }
    ],
    accountBalance: () => 1000
  });
  assert.equal(result.cashUSD, 1000);
  assert.equal(result.manualUSD, 2000);
  assert.equal(result.linkedAssets, 1);
  assert.equal(result.netWorthUSD, 3000);
});

test('net worth adds receivables and subtracts outstanding payables', () => {
  const result = calculate({
    accounts: [{ id: 'cash', name: 'Cash', currency: 'USD' }],
    accountBalance: () => 500,
    debts: [
      { direction: 'receivable', currency: 'USD', remaining: 100 },
      { direction: 'payable', currency: 'UAH', remaining: 400 }
    ]
  });
  assert.equal(result.receivableUSD, 100);
  assert.equal(result.payableUSD, 10);
  assert.equal(result.netWorthUSD, 590);
});

test('missing FX rate makes total unavailable instead of assuming zero', () => {
  const result = calculate({
    accounts: [{ id: 'euro', name: 'Euro account', currency: 'EUR' }],
    accountBalance: () => 100,
    settings: { ratesToUSD: { USD: 1 } }
  });
  assert.equal(result.netWorthUSD, null);
  assert.ok(result.missing.some(item => item.includes('EUR')));
});

test('missing crypto quote makes total unavailable instead of assuming zero', () => {
  const result = calculate({
    cryptoPortfolio: () => ({ holdings: [{ symbol: 'BTC' }], totalValueUSD: null })
  });
  assert.equal(result.netWorthUSD, null);
  assert.ok(result.missing.some(item => item.includes('крипто')));
});

test('a deleted linked account restores the manual asset as an independent asset', () => {
  const result = calculate({
    accounts: [],
    assets: [{ name: 'Deposit', value: 1000, currency: 'USD', linkedAccountId: 'deleted-account' }]
  });
  assert.equal(result.manualUSD, 1000);
  assert.equal(result.linkedAssets, 0);
  assert.equal(result.netWorthUSD, 1000);
});
