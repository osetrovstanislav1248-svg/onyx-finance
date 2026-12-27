const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/investments.js');

test('validates a diversified investment record and normalizes ticker',()=>{
 const x=api.validate({name:'S&P 500 ETF',assetType:'etf',currency:'USD',value:1200,invested:1000,income:20,costs:5,ticker:'cspx',broker:'IBKR',url:'https://example.com'});
 assert.equal(x.ticker,'CSPX');assert.equal(x.assetType,'etf');assert.equal(x.valueMinor,120000);
});
test('rejects unsafe URLs, invalid amounts and unknown types',()=>{
 assert.throws(()=>api.validate({name:'X',assetType:'stock',currency:'USD',value:1,invested:1,url:'javascript:alert(1)'}));
 assert.throws(()=>api.validate({name:'X',assetType:'stock',currency:'USD',value:-1,invested:1}));
 assert.throws(()=>api.validate({name:'X',assetType:'crypto-token',currency:'USD',value:1,invested:1}));
});
test('calculates total return including cash income and operating costs',()=>{
 const p=api.performance({value:1200,invested:1000,income:80,costs:30});
 assert.equal(p.profit,250);assert.equal(p.returnPct,25);
});
test('summarizes a mixed investment portfolio without currency conversion',()=>{
 const s=api.summarize([{value:1000,invested:900,income:50,costs:0},{value:500,invested:600,income:0,costs:20}]);
 assert.equal(s.count,2);assert.equal(s.invested,1500);assert.equal(s.currentValue,1500);assert.equal(s.profit,30);
});
