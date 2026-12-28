const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const calculatorScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1])
  .find(source => source.includes('window.onyxHealthCalculate='));

if (!calculatorScript) throw new Error('Financial Health calculator not found in index.html.');
const context = { window: {} };
vm.runInNewContext(calculatorScript, context);
const calculate = context.window.onyxHealthCalculate;

test('scores only available components and reports weighted coverage', () => {
  const result = calculate({
    income: 3000,
    expense: 2400,
    months: [
      { income: 3000, expense: 2500 },
      { income: 3000, expense: 3000 },
      { income: 3000, expense: 2400 }
    ]
  });
  assert.equal(result.defs[1][3], 100);
  assert.equal(Math.round(result.defs[3][3]), 67);
  assert.equal(result.coverage, 35);
  assert.equal(result.score, 86);
});

test('zero-activity month is included but is not a month with savings', () => {
  const result = calculate({
    income: 2000,
    expense: 1500,
    months: [
      { income: 2000, expense: 1000 },
      { income: 0, expense: 0 },
      { income: 2000, expense: 1500 }
    ]
  });
  assert.equal(Math.round(result.defs[3][3]), 67);
});

test('equal asset groups score 100 for diversification', () => {
  assert.equal(calculate({ groups: [25, 25, 25, 25] }).defs[4][3], 100);
});

test('one asset group scores zero for diversification', () => {
  assert.equal(calculate({ groups: [100] }).defs[4][3], 0);
});

test('diversification uses all asset classes, not only the largest class', () => {
  assert.equal(Math.round(calculate({ groups: [50, 50] }).defs[4][3]), 67);
  assert.equal(Math.round(calculate({ groups: [50, 25, 25] }).defs[4][3]), 83);
});

test('missing data is not treated as zero', () => {
  const result = calculate({});
  assert.equal(result.score, null);
  assert.equal(result.coverage, 0);
  assert.ok(result.defs.every(component => component[3] === null));
});

test('goal progress is capped at 100', () => {
  assert.equal(calculate({ goals: [{ target: 100, saved: 150 }] }).defs[5][3], 100);
});

test('cash-flow score reaches 100 at the 20 percent savings target', () => {
  const result = calculate({ income: 1000, expense: 800 });
  assert.equal(result.defs[1][3], 100);
});

test('debt score is zero at or above 50 percent of annual income', () => {
  const result = calculate({ income: 1000, payable: 6000 });
  assert.equal(result.defs[2][3], 0);
});

test('financial health exposes transparent formulas, practical next steps and incomplete-data coverage', () => {
  const result = calculate({
    reserve: 9000, essential: 3000,
    income: 3000, expense: 2400,
    payable: 6000,
    months: [{ income: 3000, expense: 2500 }, { income: 0, expense: 0 }, { income: 3000, expense: 2400 }],
    groups: [75, 25],
    goals: [{ target: 10000, saved: 2500 }]
  });
  assert.equal(result.coverage, 100);
  assert.equal(result.defs.length, 6);
  assert.ok(result.defs.every(x => typeof x[2] === 'string' && typeof x[5] === 'string' && typeof x[6] === 'string' && typeof x[7] === 'string'));
  assert.equal(result.defs[0][4], '3 міс. із 6');
  assert.match(result.defs[2][5], /не частка щомісячного платежу/);
  assert.equal(result.missing, 0);
});

test('invalid or incomplete monthly history is not scored as savings consistency', () => {
  const result = calculate({ months: [{ income: 100, expense: 20 }, { income: 0, expense: 0 }, { income: -1, expense: 0 }] });
  assert.equal(result.defs[3][3], null);
  assert.equal(result.coverage, 0);
});
