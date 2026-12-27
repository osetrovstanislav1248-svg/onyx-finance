const test = require('node:test');
const assert = require('node:assert/strict');
const budgetApi = require('../src/budgets.js');

test('monthly category budget sums only matching expenses in the same currency and month', () => {
  const operations = [
    {kind:'expense',c:'Продукти',n:120,date:'2026-12-03T10:00:00Z',currency:'UAH'},
    {kind:'expense',c:'продукти',n:80,date:'2026-12-18T10:00:00Z',currency:'UAH'},
    {kind:'income',c:'Продукти',n:500,date:'2026-12-18T10:00:00Z',currency:'UAH'},
    {type:'transfer',kind:'expense',c:'Продукти',n:900,date:'2026-12-18T10:00:00Z',currency:'UAH'},
    {kind:'expense',c:'Продукти',n:700,date:'2026-11-18T10:00:00Z',currency:'UAH'},
    {kind:'expense',c:'Продукти',n:30,date:'2026-12-18T10:00:00Z',currency:'USD'}
  ];
  const [row] = budgetApi.summarize(operations,[{id:'b1',month:'2026-12',category:'Продукти',limit:250,currency:'UAH'}],'2026-12');
  assert.equal(row.spent,200);
  assert.equal(row.remaining,50);
  assert.equal(row.progress,80);
  assert.equal(row.status,'warning');
});

test('budget reports over-limit spending without clamping the remaining amount', () => {
  const [row] = budgetApi.summarize([{kind:'expense',c:'Транспорт',n:125,date:'2026-12-02',currency:'UAH'}],[{month:'2026-12',category:'Транспорт',limit:100,currency:'UAH'}],'2026-12');
  assert.equal(row.remaining,-25);
  assert.equal(row.status,'over');
});

test('invalid budgets are marked and do not create a false progress percentage', () => {
  const [row] = budgetApi.summarize([],[{month:'2026-12',category:'Інше',limit:0}],'2026-12');
  assert.equal(row.status,'invalid');
  assert.equal(row.progress,null);
  assert.equal(row.remaining,null);
});

test('monthKey accepts valid dates and rejects invalid values', () => {
  assert.equal(budgetApi.monthKey('2026-12-27T10:00:00Z'),'2026-12');
  assert.equal(budgetApi.monthKey('not-a-date'),null);
});

test('copyMonth clones only missing categories into the target month', () => {
  const rows = [
    {id:'old-1',month:'2026-11',category:'Продукти',limit:8000,currency:'UAH'},
    {id:'old-2',month:'2026-11',category:'Транспорт',limit:2000,currency:'UAH'},
    {id:'new-1',month:'2026-12',category:'продукти',limit:9000,currency:'UAH'}
  ];
  const copied = budgetApi.copyMonth(rows,'2026-11','2026-12');
  assert.equal(copied.length,1);
  assert.equal(copied[0].category,'Транспорт');
  assert.equal(copied[0].month,'2026-12');
  assert.equal(budgetApi.copyMonth(rows,'2026-11','2026-11').length,0);
  assert.equal(budgetApi.copyMonth(rows,'bad','2026-12').length,0);
});

test('unbudgeted expenses are grouped by category and currency without counting transfers or covered categories', () => {
  const operations = [
    {kind:'expense',c:'Кафе',n:120,date:'2026-12-03',currency:'UAH'},
    {kind:'expense',c:'Кафе',n:80,date:'2026-12-18',currency:'UAH'},
    {kind:'expense',c:'Пальне',n:50,date:'2026-12-18',currency:'USD'},
    {kind:'expense',c:'Продукти',n:500,date:'2026-12-18',currency:'UAH'},
    {type:'transfer',kind:'expense',c:'Переказ',n:900,date:'2026-12-18',currency:'UAH'},
    {kind:'expense',c:'Інше',n:100,date:'2026-11-18',currency:'UAH'}
  ];
  const budgets = [{month:'2026-12',category:'Продукти',limit:1000,currency:'UAH'}];
  const rows = budgetApi.unbudgeted(operations,budgets,'2026-12');
  assert.deepEqual(rows.map(x=>[x.category,x.currency,x.spent,x.operations]),[
    ['Кафе','UAH',200,2],['Пальне','USD',50,1]
  ]);
});

test('unbudgeted expenses treat a budget as currency-specific', () => {
  const rows = budgetApi.unbudgeted(
    [{kind:'expense',c:'Кафе',n:10,date:'2026-12-01',currency:'USD'}],
    [{month:'2026-12',category:'Кафе',limit:100,currency:'UAH'}],
    '2026-12'
  );
  assert.equal(rows.length,1);
  assert.equal(rows[0].currency,'USD');
});

test('budget history returns chronological monthly totals and keeps currencies separate', () => {
  const operations = [
    {kind:'expense',c:'Продукти',n:100,date:'2026-10-02',currency:'UAH'},
    {kind:'expense',c:'Продукти',n:50,date:'2026-11-02',currency:'UAH'},
    {kind:'expense',c:'Пальне',n:20,date:'2026-11-03',currency:'USD'},
    {kind:'income',c:'Зарплата',n:900,date:'2026-11-04',currency:'UAH'},
    {type:'transfer',kind:'expense',c:'Переказ',n:700,date:'2026-11-05',currency:'UAH'}
  ];
  const budgets = [
    {month:'2026-10',category:'Продукти',limit:200,currency:'UAH'},
    {month:'2026-11',category:'Продукти',limit:80,currency:'UAH'},
    {month:'2026-11',category:'Пальне',limit:40,currency:'USD'}
  ];
  const rows = budgetApi.history(operations,budgets,'2026-11',2);
  assert.deepEqual(rows.map(x=>x.month),['2026-10','2026-11']);
  assert.deepEqual(rows[0].currencies.map(x=>[x.currency,x.spent,x.limit]),[['UAH',100,200]]);
  assert.deepEqual(rows[1].currencies.map(x=>[x.currency,x.spent,x.limit]),[['UAH',50,80],['USD',20,40]]);
  assert.equal(rows[1].categories.length,2);
  assert.deepEqual(budgetApi.history([],[],'invalid',6),[]);
});

test('budget history includes budget-only months with zero spending', () => {
  const [row] = budgetApi.history([], [{month:'2026-12',category:'Їжа',limit:500,currency:'UAH'}], '2026-12', 1);
  assert.equal(row.currencies[0].spent,0);
  assert.equal(row.currencies[0].limit,500);
});

test('rising categories detects sustained growth across three complete months', () => {
  const operations = [
    {kind:'expense',c:'Кафе',n:100,date:'2026-09-05',currency:'UAH'},
    {kind:'expense',c:'Кафе',n:120,date:'2026-10-05',currency:'UAH'},
    {kind:'expense',c:'Кафе',n:150,date:'2026-11-05',currency:'UAH'},
    {kind:'expense',c:'Пальне',n:100,date:'2026-09-05',currency:'UAH'},
    {kind:'expense',c:'Пальне',n:150,date:'2026-10-05',currency:'UAH'},
    {kind:'expense',c:'Пальне',n:120,date:'2026-11-05',currency:'UAH'},
    {kind:'expense',c:'Одяг',n:100,date:'2026-09-05',currency:'USD'},
    {kind:'expense',c:'Одяг',n:120,date:'2026-10-05',currency:'USD'},
    {kind:'expense',c:'Одяг',n:150,date:'2026-11-05',currency:'USD'},
    {kind:'income',c:'Кафе',n:999,date:'2026-11-06',currency:'UAH'},
    {type:'transfer',kind:'expense',c:'Кафе',n:999,date:'2026-11-07',currency:'UAH'}
  ];
  const rows = budgetApi.risingCategories(operations,'2026-11',3);
  assert.deepEqual(rows.map(x=>[x.category,x.currency,x.amounts,x.growthPct]),[
    ['Кафе','UAH',[100,120,150],50],
    ['Одяг','USD',[100,120,150],50]
  ]);
});

test('rising categories excludes the incomplete selected month and ignores gaps', () => {
  const operations = [
    {kind:'expense',c:'Кафе',n:100,date:'2026-09-05',currency:'UAH'},
    {kind:'expense',c:'Кафе',n:120,date:'2026-10-05',currency:'UAH'},
    {kind:'expense',c:'Кафе',n:150,date:'2026-11-05',currency:'UAH'},
    {kind:'expense',c:'Кафе',n:500,date:'2026-12-05',currency:'UAH'}
  ];
  const rows = budgetApi.risingCategories(operations,'2026-12',3,true);
  assert.equal(rows[0].growthPct,50);
  assert.deepEqual(rows[0].amounts,[100,120,150]);
  assert.deepEqual(budgetApi.risingCategories([{kind:'expense',c:'X',n:100,date:'2026-09-01'}],'2026-11',3),[]);
});

test('recommendations use three prior months, median, buffer and currency isolation',()=>{
 const ops=[];
 for(const [month,amount] of [['10',100],['11',1000],['12',200]])ops.push({kind:'expense',c:'Їжа',n:amount,date:'2026-'+month+'-05',currency:'UAH'});
 ops.push({kind:'expense',c:'Їжа',n:999,date:'2027-01-05',currency:'UAH'});
 ops.push({kind:'expense',c:'Їжа',n:100,date:'2026-12-05',currency:'USD'});
 const rows=budgetApi.recommendations(ops,'2027-01');
 assert.equal(rows.length,1);assert.deepEqual(rows[0].amounts,[100,1000,200]);assert.equal(rows[0].median,200);assert.equal(rows[0].suggested,210);
 assert.deepEqual(budgetApi.recommendations(ops,'2027-13'),[]);
});

test('draft recommendations remain separate by currency and expose target month',()=>{
 const ops=[];
 for(const month of ['09','10','11'])for(const currency of ['UAH','USD'])ops.push({kind:'expense',c:'Транспорт',n:100,date:'2026-'+month+'-10',currency});
 const drafts=budgetApi.recommendations(ops,'2026-12');
 assert.equal(drafts.length,2);
 assert.deepEqual(new Set(drafts.map(x=>x.currency)),new Set(['UAH','USD']));
 assert.ok(drafts.every(x=>x.targetMonth==='2026-12'&&x.suggested===110));
 assert.deepEqual(budgetApi.recommendations([], 'bad'),[]);
});

test('monthly plan separates currencies and distinguishes unknown income from zero',()=>{
 const budgets=[{month:'2027-01',currency:'UAH',limit:27000},{month:'2027-01',currency:'USD',limit:50},{month:'2027-02',currency:'UAH',limit:999}];
 const rows=budgetApi.monthlyPlan({month:'2027-01',incomes:[{currency:'UAH',amount:35000},{currency:'EUR',amount:0}],budgets,allocations:[{currency:'UAH',amount:5000},{currency:'USD',amount:10}]});
 const u=rows.find(x=>x.currency==='UAH');assert.equal(u.free,8000);assert.equal(u.remaining,3000);assert.equal(u.status,'ok');
 const d=rows.find(x=>x.currency==='USD');assert.equal(d.free,null);assert.equal(d.status,'missing-income');
 assert.equal(rows.find(x=>x.currency==='EUR').free,0);
 assert.equal(budgetApi.monthlyPlan({month:'bad'}).length,0);
 assert.equal(budgetApi.monthlyPlan({month:'2027-01',incomes:[{amount:10}],budgets:[{month:'2027-01',limit:20}]} )[0].status,'deficit');
 assert.equal(budgetApi.monthlyPlan({month:'2027-01',incomes:[{amount:10}],allocations:[{amount:20}]} )[0].status,'overallocated');
});
