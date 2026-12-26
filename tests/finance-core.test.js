const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/finance-core.js');

test('converts decimal amounts to integer minor units', () => {
  assert.equal(core.toMinorUnits(12.34), 1234);
  assert.equal(core.fromMinorUnits(1234), 12.34);
});

test('migrates legacy UAH data without changing original visible values', () => {
  const legacy = {
    ops: [{ id: 'op1', n: 125.5, k: 'expense', c: 'Food', accountId: 'a1' }],
    accounts: [{ id: 'a1', name: 'Cash', opening: 1000 }],
    assets: [{ name: 'Bond', value: 2500 }]
  };
  const result = core.migrate(legacy);
  assert.equal(result.schemaVersion, 2);
  assert.equal(result.settings.baseCurrency, 'USD');
  assert.equal(result.accounts[0].currency, 'UAH');
  assert.equal(result.accounts[0].openingBalanceMinor, 100000);
  assert.equal(result.ops[0].amountMinor, 12550);
  assert.equal(result.ops[0].currency, 'UAH');
  assert.equal(result.ops[0].rateToUSD, null);
  assert.equal(result.assets[0].valueMinor, 250000);
  assert.equal(legacy.accounts[0].opening, 1000);
});

test('migration is idempotent', () => {
  const once = core.migrate({ accounts: [{ id: 'a', opening: 12.34 }] });
  const twice = core.migrate(once);
  assert.deepEqual(twice, once);
});

test('normalizes and validates ISO-style currency codes', () => {
  assert.equal(core.normalizeCurrency('eur'), 'EUR');
  assert.throws(() => core.normalizeCurrency('USDT'));
});

test('converts currency only with an explicit positive rate', () => {
  assert.equal(core.convertMinorUnits(10000, 0.025), 250);
  assert.throws(() => core.convertMinorUnits(10000, 0));
});
