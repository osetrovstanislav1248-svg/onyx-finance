const test=require('node:test');
const assert=require('node:assert/strict');
const analytics=require('../src/analytics.js');
const rates={USD:1,UAH:0.025,EUR:1.08};
test('analytics aggregates income and expenses in selected currency and ignores transfers',()=>{
 const result=analytics.summarize([
  {kind:'income',n:40000,date:'2026-12-02',currency:'UAH'},
  {kind:'expense',n:10000,date:'2026-12-03',currency:'UAH',c:'Їжа'},
  {kind:'expense',n:100,date:'2026-12-04',currency:'USD',c:'Транспорт'},
  {type:'transfer',kind:'expense',n:999,date:'2026-12-05',currency:'UAH',c:'Переказ'}
 ],{ratesToUSD:rates,currency:'USD',from:'2026-12-01',to:'2026-12-31'});
 assert.equal(result.income,1000);
 assert.equal(result.expense,350);
 assert.equal(result.net,650);
 assert.equal(result.savingsRate,65);
 assert.equal(result.operations,3);
 assert.equal(result.categories.length,2);
});
test('analytics reports missing exchange rates rather than mixing currencies',()=>{
 const result=analytics.summarize([{kind:'expense',n:100,date:'2026-12-01',currency:'PLN'}],{ratesToUSD:rates,currency:'USD'});
 assert.equal(result.expense,0);
 assert.deepEqual(result.missingRates,['PLN']);
 assert.equal(result.excluded,1);
});
test('analytics period ranges include complete selected months through today',()=>{
 assert.deepEqual(analytics.periodRange('3',new Date(2026,11,27)),{from:'2026-10-01',to:'2026-12-27'});
 assert.equal(analytics.periodRange('all',new Date(2026,11,27)).from,'0000-01-01');
});
test('category totals include fallback category and ignore malformed dates',()=>{
 const result=analytics.summarize([
  {kind:'expense',n:20,date:'2026-12-01',currency:'UAH'},
  {kind:'expense',n:30,date:'bad',currency:'UAH'}
 ],{ratesToUSD:rates,currency:'UAH'});
 assert.equal(result.categories[0].category,'Без категорії');
 assert.equal(result.expense,20);
});

test('previous period has the same inclusive duration and ends before the selected range',()=>{
 assert.deepEqual(analytics.previousPeriodRange({from:'2026-12-01',to:'2026-12-27'}),{from:'2026-11-04',to:'2026-11-30'});
 assert.deepEqual(analytics.previousPeriodRange({from:'2026-10-01',to:'2026-12-27'}),{from:'2026-07-05',to:'2026-09-30'});
 assert.equal(analytics.previousPeriodRange({from:'0000-01-01',to:'2026-12-27'}),null);
 assert.equal(analytics.previousPeriodRange({from:'2026-12-28',to:'2026-12-01'}),null);
});

test('category breakdown preserves every category and counts its operations',()=>{
 const operations=Array.from({length:10},(_,i)=>({kind:'expense',n:(i+1)*10,date:'2026-12-01',currency:'UAH',c:'Категорія '+i}));
 operations.push({kind:'expense',n:5,date:'2026-12-02',currency:'UAH',c:'Категорія 0'});
 const result=analytics.summarize(operations,{ratesToUSD:rates,currency:'UAH'});
 assert.equal(result.categories.length,10);
 assert.equal(result.categories[0].category,'Категорія 9');
 assert.equal(result.categories.find(x=>x.category==='Категорія 0').operations,2);
 assert.equal(result.categories.reduce((sum,x)=>sum+x.amount,0),result.expense);
});

test('cash-flow trend includes zero-activity months between selected period boundaries',()=>{
 const result=analytics.summarize([
  {kind:'income',n:1000,date:'2026-10-12',currency:'UAH'},
  {kind:'expense',n:200,date:'2026-12-03',currency:'UAH'}
 ],{ratesToUSD:rates,currency:'UAH',from:'2026-10-01',to:'2026-12-27'});
 assert.deepEqual(result.months,[
  {month:'2026-10',income:1000,expense:0},
  {month:'2026-11',income:0,expense:0},
  {month:'2026-12',income:0,expense:200}
 ]);
});
test('all-time cash-flow trend starts at the first recorded month, not year zero',()=>{
 const result=analytics.summarize([
  {kind:'expense',n:50,date:'2025-01-03',currency:'UAH'},
  {kind:'income',n:100,date:'2025-03-03',currency:'UAH'}
 ],{ratesToUSD:rates,currency:'UAH',from:'0000-01-01',to:'2025-03-31'});
 assert.deepEqual(result.months.map(x=>x.month),['2025-01','2025-02','2025-03']);
 assert.equal(result.months[1].income,0);
});
