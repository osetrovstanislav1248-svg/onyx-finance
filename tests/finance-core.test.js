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
  assert.equal(result.schemaVersion, 4);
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
  assert.equal(restored.schemaVersion, 4);
  assert.equal(restored.accounts[0].opening, 100);
  assert.equal(restored.accounts[0].currency, 'UAH');
});

test('accepts legacy raw JSON backups and rejects malformed backup structures', () => {
  const restored = core.validateBackup({ accounts: [], ops: [], assets: [], goal: {} });
  assert.deepEqual(restored.ops, []);
  assert.throws(() => core.validateBackup({ accounts: [], ops: 'not-an-array', assets: [] }));
  assert.throws(() => core.validateBackup(null));
});

test('crypto ledger computes weighted average cost, fees and P&L', () => {
 const trades=[
  {type:'buy',symbol:'BTC',quantity:1,priceUSD:100,feeUSD:2,date:'2026-01-01'},
  {type:'buy',symbol:'BTC',quantity:1,priceUSD:200,feeUSD:2,date:'2026-01-02'},
  {type:'sell',symbol:'BTC',quantity:0.5,priceUSD:250,feeUSD:1,date:'2026-01-03'}
 ];
 const p=core.calculateCryptoPortfolio(trades,{BTC:{priceUSD:300,updatedAt:'2026-01-04T00:00:00Z',source:'test'}});
 assert.equal(p.holdings[0].quantity,1.5);assert.equal(p.holdings[0].costBasisUSD,228);
 assert.equal(p.holdings[0].averagePriceUSD,152);assert.equal(p.realizedPnlUSD,48);
 assert.equal(p.holdings[0].currentValueUSD,450);assert.equal(p.holdings[0].unrealizedPnlUSD,222);
});
test('crypto ledger rejects overselling and malformed trades',()=>{
 assert.throws(()=>core.calculateCryptoPortfolio([{type:'sell',symbol:'ETH',quantity:1,priceUSD:100}],{}),/available balance/);
 assert.throws(()=>core.calculateCryptoPortfolio([{type:'buy',symbol:'ETH',quantity:-1,priceUSD:100}],{}));
});
test('migration initializes crypto fields and preserves existing crypto data',()=>{
 const old=core.migrate({accounts:[],ops:[],assets:[]});assert.deepEqual(old.cryptoTransactions,[]);assert.deepEqual(old.cryptoQuotes,{});
 const current=core.migrate({accounts:[],ops:[],assets:[],cryptoTransactions:[{id:'x'}],cryptoQuotes:{BTC:{priceUSD:1}}});
 assert.equal(current.cryptoTransactions.length,1);assert.equal(current.cryptoQuotes.BTC.priceUSD,1);
});


test('rejects malformed optional backup collections instead of silently discarding them', () => {
  const base = { accounts: [], ops: [], assets: [], goal: {} };
  for (const field of ['portfolioSnapshots', 'plannedEvents', 'debts', 'reconciliations', 'investmentTransactions']) {
    assert.throws(() => core.validateBackup({ ...base, [field]: {} }), new RegExp(field));
  }
  assert.throws(() => core.validateBackup({ ...base, cryptoTransactions: {} }));
  assert.throws(() => core.validateBackup({ ...base, settings: { wishlist: {} } }), /wishlist/);
  assert.throws(() => core.validateBackup({ ...base, settings: { ratesToUSD: [] } }), /exchange rates/);
  assert.throws(() => core.validateBackup({ ...base, cryptoQuotes: [] }), /crypto quotes/);
});

test('preserves all supported backup collections during validation and migration', () => {
  const data = {
    accounts: [], ops: [], assets: [], goal: {},
    portfolioSnapshots: [{ day: '2026-12-27', totalUSD: 10 }],
    plannedEvents: [{ id: 'p1', title: 'Rent' }],
    debts: [{ id: 'd1', amount: 100, payments: [] }],
    reconciliations: [{ id: 'r1', difference: 0 }],
    investmentTransactions: [{ id: 'i1', type: 'income' }],
    cryptoTransactions: [{ id: 'c1', type: 'buy' }],
    cryptoQuotes: { BTC: { priceUSD: 100 } },
    settings: { wishlist: [{ id: 'w1', title: 'Laptop' }], ratesToUSD: { USD: 1 } }
  };
  const restored = core.validateBackup({ app: 'ONYX Finance', backupVersion: 1, data });
  for (const field of ['portfolioSnapshots', 'plannedEvents', 'debts', 'reconciliations', 'investmentTransactions', 'cryptoTransactions']) {
    assert.deepEqual(restored[field], data[field], field);
  }
  assert.deepEqual(restored.cryptoQuotes, data.cryptoQuotes);
  assert.deepEqual(restored.settings.wishlist, data.settings.wishlist);
});

 test('money conversion rejects overflow and rounds signed half cents symmetrically', () => {
  assert.throws(() => core.toMinorUnits(Number.MAX_SAFE_INTEGER), RangeError);
  assert.equal(core.toMinorUnits(-1.005), -101);
  assert.equal(core.toMinorUnits(1.005), 101);
  assert.equal(core.toMinorUnits(0), 0);
});

test('migration preserves legacy income type and amount when computing account balance', () => {
  const migrated = core.migrate({
    accounts: [{ id: 'cash', name: 'Готівка', opening: 100 }],
    ops: [{ id: 'legacy-income', type: 'income', accountId: 'cash', amount: 8000 }]
  });
  assert.equal(migrated.ops[0].kind, 'income');
  assert.equal(migrated.ops[0].amountMinor, 800000);
  assert.equal(core.fromMinorUnits(core.calculateAccountBalanceMinor(migrated.accounts[0], migrated.ops)), 8100);
});

test('account ledger adds income to the opening cash balance and uses integer cents', () => {
  const account = { id: 'cash', opening: 100, openingBalanceMinor: 10000, currency: 'UAH' };
  const operations = [{ id: 'income-8k', accountId: 'cash', kind: 'income', n: 8000, amountMinor: 800000 }];
  assert.equal(core.calculateAccountBalanceMinor(account, operations), 810000);
  assert.equal(core.fromMinorUnits(core.calculateAccountBalanceMinor(account, operations)), 8100);
});
test('account ledger supports legacy opening fields and income/expense type aliases', () => {
  const account = { id: 'cash', openingBalance: 100, currency: 'UAH' };
  const operations = [{ accountId: 'cash', type: 'income', amount: 8000 }, { accountId: 'cash', type: 'expense', amount: 25.5 }];
  assert.equal(core.fromMinorUnits(core.calculateAccountBalanceMinor(account, operations)), 8074.5);
});
test('account ledger applies cross-currency transfer amounts to the correct accounts', () => {
  const cash = { id: 'cash', opening: 100 }, usd = { id: 'usd', opening: 10 };
  const transfers = [{ type: 'transfer', from: 'cash', to: 'usd', sourceAmount: 4000, destinationAmount: 100, sourceAmountMinor: 400000, destinationAmountMinor: 10000 }];
  assert.equal(core.fromMinorUnits(core.calculateAccountBalanceMinor(cash, transfers)), -3900);
  assert.equal(core.fromMinorUnits(core.calculateAccountBalanceMinor(usd, transfers)), 110);
});


test('migration trusts explicit legacy income type over a conflicting stale kind alias', () => {
  const migrated = core.migrate({
    accounts: [{ id: 'cash', name: 'Готівка', opening: 100 }],
    ops: [{ id: 'legacy-income-conflict', type: 'income', kind: 'expense', k: 'expense', accountId: 'cash', amount: 8000 }]
  });
  assert.equal(migrated.ops[0].kind, 'income');
  assert.equal(core.fromMinorUnits(core.calculateAccountBalanceMinor(migrated.accounts[0], migrated.ops)), 8100);
});

test('normalizes transfer amounts to minor units before validating same-currency equality', () => {
  const transfer = core.createTransfer({
    from: 'cash', to: 'card', sourceAmount: 10.004, destinationAmount: 10,
    sourceCurrency: 'UAH', destinationCurrency: 'UAH'
  });
  assert.equal(transfer.sourceAmountMinor, 1000);
  assert.equal(transfer.destinationAmountMinor, 1000);
  assert.equal(transfer.sourceAmount, 10);
  assert.equal(transfer.destinationAmount, 10);
});

test('rejects transfers with invalid accounts, sub-minor amounts, or invalid dates', () => {
  const base = { from: 'cash', to: 'card', sourceAmount: 1, destinationAmount: 1, sourceCurrency: 'UAH', destinationCurrency: 'UAH' };
  assert.throws(() => core.createTransfer({ ...base, to: 'cash' }), /different valid accounts/);
  assert.throws(() => core.createTransfer({ ...base, from: '' }), /different valid accounts/);
  assert.throws(() => core.createTransfer({ ...base, sourceAmount: 0.001 }), /at least one minor/);
  assert.throws(() => core.createTransfer({ ...base, date: '2026-02-30' }), /date must be valid/);
});

test('core backup validation accepts current OSETR and legacy ONYX envelopes', () => {
  const data = { accounts: [], ops: [], assets: [] };
  for (const app of ['OSETR', 'ONYX Finance']) {
    const restored = core.validateBackup({ app, backupVersion: 1, data });
    assert.deepEqual(restored.accounts, []);
    assert.deepEqual(restored.ops, []);
    assert.deepEqual(restored.assets, []);
  }
});

test('account ledger subtracts an external transfer without treating it as an expense', () => {
  const migrated = core.migrate({
    accounts: [{ id: 'cash', name: 'Картка', opening: 100 }],
    ops: [{
      id: 'external-transfer-1', type: 'transfer', from: 'cash', to: null,
      sourceAmount: 1, destinationAmount: null, sourceCurrency: 'UAH',
      destinationCurrency: null, sourceAmountMinor: 100, destinationAmountMinor: null
    }]
  });
  assert.equal(migrated.ops[0].type, 'transfer');
  assert.equal(migrated.ops[0].to, null);
  assert.equal(core.calculateAccountBalanceMinor(migrated.accounts[0], migrated.ops), 9900);
  assert.equal(migrated.ops[0].kind, undefined);
});
