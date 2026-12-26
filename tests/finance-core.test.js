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


test('creates a cross-currency transfer with both amounts and an exchange-rate snapshot', () => {
  const transfer = core.createTransfer({
    id: 'fx1', from: 'uah', to: 'usd',
    sourceAmount: 4000, destinationAmount: 100,
    sourceCurrency: 'uah', destinationCurrency: 'usd',
    date: '2026-12-26T12:00:00.000Z'
  });
  assert.equal(transfer.type, 'transfer');
  assert.equal(transfer.sourceAmount, 4000);
  assert.equal(transfer.destinationAmount, 100);
  assert.equal(transfer.exchangeRate, 0.025);
  assert.equal(transfer.sourceAmountMinor, 400000);
  assert.equal(transfer.destinationAmountMinor, 10000);
  assert.equal(transfer.rateSource, 'manual-exchange-confirmation');
});

test('rejects unequal amounts for same-currency transfers', () => {
  assert.throws(() => core.createTransfer({
    from: 'a', to: 'b', sourceAmount: 100, destinationAmount: 99,
    sourceCurrency: 'UAH', destinationCurrency: 'UAH'
  }));
});

test('builds consistent cross-currency rates from official NBU UAH quotes', () => {
  const result = core.buildRatesToUSD([
    { cc: 'USD', rate: 40, exchangedate: '26.12.2026' },
    { cc: 'EUR', rate: 48, exchangedate: '26.12.2026' },
    { cc: 'PLN', rate: 10, exchangedate: '26.12.2026' }
  ]);
  assert.equal(result.ratesToUSD.USD, 1);
  assert.equal(result.ratesToUSD.UAH, 1 / 40);
  assert.equal(result.ratesToUSD.EUR, 48 / 40);
  assert.equal(result.ratesToUSD.PLN, 10 / 40);
  assert.equal(result.ratesToUAH.EUR, 48);
  assert.equal(result.rateDate, '26.12.2026');
  assert.throws(() => core.buildRatesToUSD([{ cc: 'EUR', rate: 48 }]));
});


test('validates wrapped ONYX backups and migrates their data', () => {
  const backup = {
    app: 'ONYX Finance', backupVersion: 1, createdAt: '2026-12-26T12:00:00.000Z',
    data: { accounts: [{ id: 'cash', name: 'Cash', opening: 100 }], ops: [], assets: [], goal: {} }
  };
  const restored = core.validateBackup(backup);
  assert.equal(restored.schemaVersion, 2);
  assert.equal(restored.accounts[0].opening, 100);
  assert.equal(restored.accounts[0].currency, 'UAH');
});

test('accepts legacy raw JSON backups and rejects malformed backup structures', () => {
  const restored = core.validateBackup({ accounts: [], ops: [], assets: [], goal: {} });
  assert.deepEqual(restored.ops, []);
  assert.throws(() => core.validateBackup({ accounts: [], ops: 'not-an-array', assets: [] }));
  assert.throws(() => core.validateBackup(null));
});
