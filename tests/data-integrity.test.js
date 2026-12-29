const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../src/finance-core.js');
globalThis.ONYXFinanceCore=core;
const integrity=require('../src/data-integrity.js');

test('clean account, operation, transfer and asset data has no issues',()=>{
 const r=integrity.auditData({
  accounts:[{id:'cash',opening:100,currency:'UAH'},{id:'usd',opening:0,currency:'USD'}],
  ops:[{id:'i1',n:50,kind:'income',c:'Salary',accountId:'cash',currency:'UAH',date:'2026-12-01'},
   {id:'t1',type:'transfer',from:'cash',to:'usd',sourceAmount:40,destinationAmount:1,sourceCurrency:'UAH',destinationCurrency:'USD',date:'2026-12-02'}],
  assets:[{name:'Bond',value:100,currency:'UAH'}]
 });
 assert.deepEqual(r.summary,{errors:0,warnings:0,info:0});
});

test('detects duplicate ids, missing accounts, invalid amounts and dates',()=>{
 const r=integrity.auditData({
  accounts:[{id:'a',opening:0,currency:'UAH'},{id:'a',opening:0,currency:'UAH'}],
  ops:[{id:'x',n:-5,kind:'expense',c:'Food',accountId:'missing',date:'not-a-date'},
   {id:'x',n:10,kind:'income',c:'Salary',accountId:'a',date:'2026-12-01'}],
  assets:[]
 });
 const codes=r.issues.map(x=>x.code);
 for(const code of ['duplicate-account-id','duplicate-operation-id','invalid-operation-amount','invalid-operation-date','missing-operation-account'])assert.ok(codes.includes(code),code);
 assert.ok(r.summary.errors>=2);
 assert.ok(r.summary.warnings>=3);
});

test('does not flag legacy transfer and normal same-currency records incorrectly',()=>{
 const r=integrity.auditData({
  accounts:[{id:'a',opening:100},{id:'b',opening:0}],
  ops:[{id:'t',type:'transfer',from:'a',to:'b',amount:25,currency:'UAH',date:'2026-12-01'}],
  assets:[]
 });
 assert.deepEqual(r.summary,{errors:0,warnings:0,info:0});
});

test('reports malformed assets and unknown operation kinds without mutating input',()=>{
 const input={accounts:[{id:'a',opening:0}],ops:[{id:'o',n:10,kind:'refund',c:'Other',accountId:'a',date:'2026-12-01'}],assets:[{name:'',value:-1,currency:'UAH'}]};
 const before=JSON.stringify(input);
 const r=integrity.auditData(input);
 assert.ok(r.issues.some(x=>x.code==='invalid-operation-kind'));
 assert.ok(r.issues.some(x=>x.code==='invalid-asset-value'));
 assert.ok(r.issues.some(x=>x.code==='missing-asset-name'));
 assert.equal(JSON.stringify(input),before);
 const missingDate=integrity.auditData({accounts:[],ops:[],assets:[],cryptoTransactions:[{type:'buy',symbol:'SOL',quantity:1,priceUSD:10}],cryptoQuotes:{}});
 assert.equal(missingDate.issues.filter(x=>x.code==='invalid-crypto-date').length,1);
});

test('checks debt repayment totals and invalid debt records',()=>{
 const r=integrity.auditData({accounts:[],ops:[],assets:[],debts:[
  {id:'d1',direction:'payable',amount:100,currency:'UAH',date:'2026-12-01',payments:[{amount:120,date:'2026-12-02'}]},
  {id:'d2',direction:'unknown',amount:-5,currency:'USDT',date:'bad',payments:[]}
 ]});
 const codes=r.issues.map(x=>x.code);
 for(const code of ['debt-overpaid','invalid-debt-direction','invalid-debt-amount','invalid-debt-currency','invalid-debt-date'])assert.ok(codes.includes(code),code);
});

test('checks crypto history using the official portfolio calculator',()=>{
 const r=integrity.auditData({accounts:[],ops:[],assets:[],cryptoTransactions:[
  {type:'sell',symbol:'BTC',quantity:1,priceUSD:100,date:'2026-12-01'}
 ],cryptoQuotes:{}});
 assert.ok(r.issues.some(x=>x.code==='invalid-crypto-ledger'));
});

test('every integrity finding includes practical guidance and record location',()=>{
 const r=integrity.auditData({accounts:[{id:'a',opening:'bad',currency:'UAH'}],ops:[{id:'o',n:-5,kind:'expense',c:'Їжа',accountId:'a',date:'bad'}],assets:[],debts:[]});
 const issue=r.issues.find(x=>x.code==='invalid-opening-balance');
 assert.equal(issue.entity,'account');
 assert.equal(issue.index,0);
 assert.ok(issue.recommendation.includes('Звір'));
 assert.ok(r.issues.every(x=>typeof x.recommendation==='string'&&x.recommendation.length>10));
});

test('audits financial goals, linked accounts, currencies and duplicate allocations',()=>{
 const r=integrity.auditData({accounts:[{id:'savings',opening:100,currency:'UAH'},{id:'usd',opening:0,currency:'USD'}],ops:[],assets:[],settings:{financialGoals:[
  {id:'g1',name:'Резерв',target:1000,currency:'UAH',accountId:'savings',status:'active'},
  {id:'g2',name:'Подорож',target:500,currency:'USD',accountId:'savings',status:'active'},
  {id:'g3',name:'Дім',target:-1,currency:'UAH',accountId:'missing',status:'active'},
  {id:'g4',name:'Авто',target:100,currency:'UAH',accountId:'savings',status:'active'}
 ]}});
 const codes=r.issues.map(x=>x.code);
 for(const code of ['financial-goal-currency-mismatch','invalid-financial-goal-target','missing-financial-goal-account','duplicate-active-goal-account'])assert.ok(codes.includes(code),code);
 assert.ok(r.issues.filter(x=>x.entity==='goal').every(x=>Number.isInteger(x.index)&&x.recommendation.length>10));
});
test('does not report a completed goal as a duplicate active account allocation',()=>{
 const r=integrity.auditData({accounts:[{id:'savings',opening:0,currency:'UAH'}],ops:[],assets:[],settings:{financialGoals:[
  {id:'g1',name:'Резерв',target:1000,currency:'UAH',accountId:'savings',status:'completed'},
  {id:'g2',name:'Подорож',target:500,currency:'UAH',accountId:'savings',status:'active'}
 ]}});
 assert.ok(!r.issues.some(x=>x.code==='duplicate-active-goal-account'));
});


test('does not treat null, blank strings or booleans as valid financial amounts',()=>{
 const r=integrity.auditData({
  accounts:[{id:'a',opening:null,currency:'UAH'}],
  ops:[
   {id:'blank',n:'   ',kind:'expense',c:'Food',accountId:'a',currency:'UAH',date:'2026-12-01'},
   {id:'boolean',n:true,kind:'income',c:'Other',accountId:'a',currency:'UAH',date:'2026-12-01'}
  ],
  assets:[{id:'asset',name:'Asset',value:null,currency:'UAH'}],
  debts:[{id:'debt',direction:'payable',amount:'',currency:'UAH',date:'2026-12-01',payments:[]}]
 });
 const codes=r.issues.map(x=>x.code);
 assert.ok(codes.includes('invalid-operation-amount'));
 assert.ok(codes.includes('invalid-asset-value'));
 assert.ok(codes.includes('invalid-debt-amount'));
 assert.equal(codes.includes('invalid-opening-balance'),false);
});


test('detects duplicate asset ids and links to missing accounts without mutating data',()=>{
 const input={accounts:[{id:'cash',opening:0,currency:'UAH'}],ops:[],assets:[
  {id:'asset-1',name:'Deposit',value:100,currency:'UAH',linkedAccountId:'cash'},
  {id:'asset-1',name:'Second record',value:200,currency:'UAH',linkedAccountId:'deleted-account'}
 ]};
 const before=JSON.stringify(input);
 const r=integrity.auditData(input);
 const codes=r.issues.map(x=>x.code);
 assert.ok(codes.includes('duplicate-asset-id'));
 assert.ok(codes.includes('missing-asset-account'));
 assert.equal(r.issues.find(x=>x.code==='missing-asset-account').index,1);
 assert.equal(JSON.stringify(input),before);
});

test('does not flag independent assets or valid linked account references',()=>{
 const r=integrity.auditData({accounts:[{id:'cash',opening:0,currency:'UAH'}],ops:[],assets:[
  {id:'asset-1',name:'Independent',value:100,currency:'UAH'},
  {id:'asset-2',name:'Linked',value:200,currency:'UAH',linkedAccountId:'cash'}
 ]});
 assert.equal(r.summary.warnings,0);
 assert.equal(r.summary.errors,0);
});


test('detects reconciliation records linked to missing accounts or invalid dates',()=>{
 const r=integrity.auditData({accounts:[{id:'cash',opening:0,currency:'UAH'}],ops:[],assets:[],reconciliations:[
  {id:'r1',accountId:'cash',date:'2026-12-01',expected:100,actual:100,difference:0},
  {id:'r2',accountId:'deleted-account',date:'not-a-date',expected:100,actual:90,difference:-10}
 ]});
 const codes=r.issues.map(x=>x.code);
 assert.ok(codes.includes('missing-reconciliation-account'));
 assert.ok(codes.includes('invalid-reconciliation-date'));
 assert.equal(r.issues.find(x=>x.code==='missing-reconciliation-account').index,1);
});


test('rejects impossible calendar dates while accepting leap days and full timestamps',()=>{
 const r=integrity.auditData({
  accounts:[{id:'cash',opening:0,currency:'UAH'}],
  ops:[
   {id:'bad-leap',n:1,kind:'income',c:'Other',accountId:'cash',date:'2027-02-29'},
   {id:'bad-month',n:1,kind:'income',c:'Other',accountId:'cash',date:'2027-13-01'},
   {id:'bad-day',n:1,kind:'income',c:'Other',accountId:'cash',date:'2027-04-31'},
   {id:'good-leap',n:1,kind:'income',c:'Other',accountId:'cash',date:'2028-02-29'},
   {id:'good-time',n:1,kind:'income',c:'Other',accountId:'cash',date:'2028-02-29T12:30:00.000Z'}
  ],
  assets:[],
  debts:[{id:'d1',direction:'payable',amount:10,currency:'UAH',date:'2027-02-29',payments:[]}]
 });
 const invalidDates=r.issues.filter(x=>x.code==='invalid-operation-date');
 assert.equal(invalidDates.length,3);
 assert.equal(r.issues.filter(x=>x.code==='invalid-debt-date').length,1);
 assert.equal(invalidDates.some(x=>x.index===3||x.index===4),false);
});

test('detects malformed local collections instead of silently treating them as empty',()=>{
 const r=integrity.auditData({accounts:{cash:100},ops:[],assets:[],debts:{},settings:{financialGoals:{}}});
 const findings=r.issues.filter(x=>x.code==='invalid-collection');
 assert.equal(findings.length,3);
 assert.ok(findings.some(x=>x.entity==='accounts'));
 assert.ok(findings.some(x=>x.entity==='debts'));
 assert.ok(findings.some(x=>x.entity==='goal'));
});

test('flags invalid crypto dates without mutating transaction history',()=>{
 const input={accounts:[],ops:[],assets:[],cryptoTransactions:[
  {type:'buy',symbol:'BTC',quantity:1,priceUSD:100,date:'2026-02-30'},
  {type:'buy',symbol:'ETH',quantity:1,priceUSD:100,date:'2026-02-28'}
 ],cryptoQuotes:{}};
 const before=JSON.stringify(input);
 const r=integrity.auditData(input);
 assert.equal(r.issues.filter(x=>x.code==='invalid-crypto-date').length,1);
 assert.equal(r.issues.find(x=>x.code==='invalid-crypto-date').index,0);
 assert.equal(JSON.stringify(input),before);
});
