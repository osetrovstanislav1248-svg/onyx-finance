const test=require('node:test');const assert=require('node:assert/strict');const api=require('../src/investments.js');
test('validates diversified records and normalizes ticker',()=>{const x=api.validate({name:'S&P 500 ETF',assetType:'etf',currency:'USD',value:1200,invested:1000,income:20,costs:5,ticker:'cspx',broker:'IBKR',url:'https://example.com'});assert.equal(x.ticker,'CSPX');assert.equal(x.valueMinor,120000)});
test('uses the selected asset category as a fallback name when the custom name is empty',()=>{const x=api.validate({name:'   ',assetType:'bond',currency:'UAH',value:1000,invested:1000});assert.equal(x.name,'Облігації')});
test('rejects unsafe URLs, invalid amounts and unknown types',()=>{assert.throws(()=>api.validate({name:'X',assetType:'stock',currency:'USD',value:1,invested:1,url:'javascript:alert(1)'}));assert.throws(()=>api.validate({name:'X',assetType:'stock',currency:'USD',value:-1,invested:1}));assert.throws(()=>api.validate({name:'X',assetType:'crypto-token',currency:'USD',value:1,invested:1}))});
test('calculates total return including income and costs',()=>{const p=api.performance({value:1200,invested:1000,income:80,costs:30});assert.equal(p.profit,250);assert.equal(p.returnPct,25)});
test('summarizes mixed portfolio values without FX conversion',()=>{const s=api.summarize([{value:1000,invested:900,income:50,costs:0},{value:500,invested:600,income:0,costs:20}]);assert.equal(s.count,2);assert.equal(s.invested,1500);assert.equal(s.currentValue,1500);assert.equal(s.profit,30)});
test('applies rent/dividend income and operating costs to asset',()=>{const a=api.validate({name:'Комерційне приміщення',assetType:'real_estate',currency:'UAH',value:500000,invested:450000});const income=api.applyTransaction(a,{assetId:a.id||'a',type:'income',amount:12000,date:'2026-12-01'});const cost=api.applyTransaction(income,{assetId:'a',type:'expense',amount:2000,date:'2026-12-02'});assert.equal(cost.income,12000);assert.equal(cost.costs,2000);assert.equal(api.performance(cost).profit,60000)});
test('additional contribution and valuation update balance without adding cashflow twice',()=>{let a=api.validate({name:'Taxi',assetType:'taxi',currency:'UAH',value:200000,invested:200000});a=api.applyTransaction(a,{assetId:'a',type:'contribution',amount:25000,date:'2026-12-01'});assert.equal(a.value,225000);assert.equal(a.invested,225000);a=api.applyTransaction(a,{assetId:'a',type:'valuation',amount:210000,date:'2026-12-02'});assert.equal(a.value,210000);assert.equal(api.performance(a).profit,-15000)});
test('partial sale realizes gain and reduces units and cost basis proportionally',()=>{let a=api.validate({name:'ETF',assetType:'etf',currency:'USD',value:1200,invested:1000,units:10});a=api.applyTransaction(a,{assetId:'a',type:'sale',amount:240,units:2,date:'2026-12-01'});assert.equal(a.units,8);assert.equal(a.invested,800);assert.equal(a.value,960);assert.equal(a.realizedProfit,40);assert.equal(api.performance(a).profit,200)});
test('full sale closes asset and records realized result',()=>{let a=api.validate({name:'Stock',assetType:'stock',currency:'USD',value:1100,invested:1000,units:4});a=api.applyTransaction(a,{assetId:'a',type:'sale',amount:1100,date:'2026-12-01'});assert.equal(a.value,0);assert.equal(a.invested,0);assert.equal(a.realizedProfit,100);assert.equal(api.performance(a).profit,100)});
test('rejects selling more units than held',()=>{const a=api.validate({name:'ETF',assetType:'etf',currency:'USD',value:100,invested:100,units:2});assert.throws(()=>api.applyTransaction(a,{assetId:'a',type:'sale',amount:100,units:3,date:'2026-12-01'}))});

test('keeps optional linked account on a journal transaction',()=>{const tx=api.validateTransaction({assetId:'a',type:'income',amount:100,date:'2026-12-03',accountId:'bank-1'});assert.equal(tx.accountId,'bank-1')});
test('valuation can be set to zero but cash journal events must be positive',()=>{assert.equal(api.validateTransaction({assetId:'a',type:'valuation',amount:0,date:'2026-12-03'}).amount,0);assert.throws(()=>api.validateTransaction({assetId:'a',type:'income',amount:0,date:'2026-12-03'}))});

test('compares cash yield and total return separately by currency',()=>{
 const items=[{id:'a',name:'Оренда',assetType:'taxi',currency:'UAH',value:110000,invested:100000,income:12000,costs:2000},{id:'b',name:'ETF',assetType:'etf',currency:'USD',value:1200,invested:1000,income:0,costs:0}];
 const rows=api.compare(items,[]);
 assert.equal(rows[0].cashYieldPct,10);
 assert.equal(rows[0].totalReturnPct,20);
 assert.equal(rows[1].cashYieldPct,0);
 assert.equal(rows[1].currency,'USD');
});
test('annualizes cash yield only with at least two dated cash events over 30 days',()=>{
 const item={id:'a',name:'Rental',currency:'UAH',value:100000,invested:100000,income:6000,costs:1000};
 const tx=[{assetId:'a',type:'income',amount:3000,date:'2026-01-01'},{assetId:'a',type:'income',amount:3000,date:'2026-03-02'},{assetId:'a',type:'expense',amount:1000,date:'2026-02-01'}];
 const row=api.compare([item],tx)[0];
 assert.equal(row.cashEvents,3);
 assert.ok(row.annualizedCashYieldPct>0);
 assert.equal(api.compare([item],[tx[0]])[0].annualizedCashYieldPct,null);
});
