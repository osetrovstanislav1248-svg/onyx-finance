const test = require('node:test');
const assert = require('node:assert/strict');
const health = require('../src/financial-health.js');

test('financial health uses transparent weighted components and exposes formulas', () => {
  const result = health.calculateFinancialHealth({
    emergencyFund: { liquidReserve: 60000, essentialMonthlyExpenses: 10000 },
    cashFlow: { monthlyIncome: 30000, monthlyExpenses: 24000 },
    debtBurden: { monthlyDebtPayments: 3000, monthlyIncome: 30000 },
    savingsConsistency: { monthsWithSavings: 5, monthsObserved: 6 },
    diversification: { assetValues: [{class:'cash',value:100},{class:'bonds',value:100},{class:'crypto',value:100},{class:'property',value:100}] },
    goalProgress: { goals: [{targetAmount:1000,currentAmount:500},{targetAmount:2000,currentAmount:1000}] }
  });
  assert.equal(result.status, 'complete');
  assert.equal(result.dataCoverage, 100);
  assert.equal(result.score, 91.7);
  assert.equal(result.components.length, 6);
  assert.ok(result.components.every(x => x.formula && x.explanation && x.status === 'scored'));
});

test('missing financial health inputs are not scored as zero', () => {
  const result = health.calculateFinancialHealth({});
  assert.equal(result.score, null);
  assert.equal(result.status, 'insufficient-data');
  assert.equal(result.dataCoverage, 0);
  assert.ok(result.components.every(x => x.score === null && x.status === 'insufficient-data'));
});

test('partial score is reweighted only across available components and reports coverage', () => {
  const result = health.calculateFinancialHealth({
    cashFlow: { monthlyIncome: 20000, monthlyExpenses: 18000 },
    debtBurden: { monthlyDebtPayments: 0, monthlyIncome: 20000 }
  });
  assert.equal(result.status, 'partial');
  assert.equal(result.dataCoverage, 35);
  assert.equal(result.score, 100);
  assert.equal(result.availableComponents, 2);
});

test('emergency fund score caps at target coverage and handles no reserve', () => {
  const full = health.calculateFinancialHealth({emergencyFund:{liquidReserve:90000,essentialMonthlyExpenses:10000}});
  assert.equal(full.components[0].score, 100);
  const none = health.calculateFinancialHealth({emergencyFund:{liquidReserve:0,essentialMonthlyExpenses:10000}});
  assert.equal(none.components[0].score, 0);
});

test('debt burden score declines between healthy and critical thresholds', () => {
  const result = health.calculateFinancialHealth({debtBurden:{monthlyDebtPayments:9750,monthlyIncome:30000}});
  assert.ok(result.components[2].score > 0 && result.components[2].score < 100);
});

test('invalid inputs are treated as missing rather than fabricated values', () => {
  const result = health.calculateFinancialHealth({
    emergencyFund:{liquidReserve:-1,essentialMonthlyExpenses:0},
    cashFlow:{monthlyIncome:0,monthlyExpenses:100},
    diversification:{assetValues:[{class:'cash',value:0}]}
  });
  assert.equal(result.components[0].status,'insufficient-data');
  assert.equal(result.components[1].status,'insufficient-data');
  assert.equal(result.components[4].status,'insufficient-data');
});
