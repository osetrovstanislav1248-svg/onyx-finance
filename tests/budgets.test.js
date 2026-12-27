const test = require('node:test');
const assert = require('node:assert/strict');
const budgets = require('../src/budgets.js');

test('monthly category budget sums only matching expenses in the same currency and month', () => {
  const operations = [
    {kind:'expense',c:'Продукти',n:120,date:'2026-12-03T10:00:00Z',currency:'UAH'},
    {kind:'expense',c:'продукти',n:80,date:'2026-12-18T10:00:00Z',currency:'UAH'},
    {kind:'income',c:'Продукти',n:500,date:'2026-12-18T10:00:00Z',currency:'UAH'},
    {type:'transfer',kind:'expense',c:'Продукти',n:900,date:'2026-12-18T10:00:00Z',currency:'UAH'},
    {kind:'expense',c:'Продукти',n:700,date:'2026-11-18T10:00:00Z',currency:'UAH'},
    {kind:'expense',c:'Продукти',n:30,date:'2026-12-18T10:00:00Z',currency:'USD'}
  ];
  const [row] = budgets.summarize(operations,[{id:'b1',month:'2026-12',category:'Продукти',limit:250,currency:'UAH'}],'2026-12');
  assert.equal(row.spent,200);
  assert.equal(row.remaining,50);
  assert.equal(row.progress,80);
  assert.equal(row.status,'warning');
});

test('budget reports over-limit spending without clamping the remaining amount', () => {
  const [row] = budgets.summarize([{kind:'expense',c:'Транспорт',n:125,date:'2026-12-02',currency:'UAH'}],[{month:'2026-12',category:'Транспорт',limit:100,currency:'UAH'}],'2026-12');
  assert.equal(row.remaining,-25);
  assert.equal(row.status,'over');
});

test('invalid budgets are marked and do not create a false progress percentage', () => {
  const [row] = budgets.summarize([],[{month:'2026-12',category:'Інше',limit:0}],'2026-12');
  assert.equal(row.status,'invalid');
  assert.equal(row.progress,null);
  assert.equal(row.remaining,null);
});

test('monthKey accepts valid dates and rejects invalid values', () => {
  assert.equal(budgets.monthKey('2026-12-27T10:00:00Z'),'2026-12');
  assert.equal(budgets.monthKey('not-a-date'),null);
});

test('copyMonth clones only missing categories into the target month', () => {
  const rows = [
    {id:'old-1',month:'2026-11',category:'Продукти',limit:8000,currency:'UAH'},
    {id:'old-2',month:'2026-11',category:'Транспорт',limit:2000,currency:'UAH'},
    {id:'new-1',month:'2026-12',category:'продукти',limit:9000,currency:'UAH'}
  ];
  const copied = budgets.copyMonth(rows,'2026-11','2026-12');
  assert.equal(copied.length,1);
  assert.equal(copied[0].category,'Транспорт');
  assert.equal(copied[0].month,'2026-12');
  assert.equal(budgets.copyMonth(rows,'2026-11','2026-11').length,0);
  assert.equal(budgets.copyMonth(rows,'bad','2026-12').length,0);
});
