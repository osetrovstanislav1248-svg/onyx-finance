const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/reconciliation.js');

test('calculates balance from opening amount, income, expenses and transfers',()=>{
 const account={id:'a',opening:100};
 const ops=[{accountId:'a',kind:'income',n:50},{accountId:'a',kind:'expense',n:20},{type:'transfer',from:'a',to:'b',amount:10}];
 assert.equal(api.calculatedBalance(account,ops),120);
});
test('supports legacy kind aliases and string account identifiers',()=>{
 const account={id:7,opening:20};
 assert.equal(api.calculatedBalance(account,[{accountId:'7',k:'income',n:5},{accountId:7,k:'expense',n:2}]),23);
});
test('same-currency and cross-currency transfers use the correct side amount',()=>{
 const account={id:'a',opening:100};
 const ops=[{type:'transfer',from:'a',to:'b',sourceAmount:20,destinationAmount:22},{type:'transfer',from:'c',to:'a',sourceAmount:30,destinationAmount:27}];
 assert.equal(api.calculatedBalance(account,ops),107);
});
test('compares balances with a one-cent rounding tolerance',()=>{
 assert.equal(api.compare(100,100.004).status,'matched');
 assert.equal(api.compare(100,99.99).status,'mismatch');
 assert.equal(api.compare(100,99.99).difference,-0.01);
});
test('creates an immutable reconciliation snapshot with operation count and status',()=>{
 const input={id:'r1',accountId:'a',expected:120,actual:115,note:'Комісія',operationCount:4};
 const before=JSON.stringify(input),record=api.createRecord(input);
 assert.equal(record.difference,-5);assert.equal(record.status,'mismatch');assert.equal(record.operationCount,4);assert.equal(JSON.stringify(input),before);
});
test('rejects missing account, blank actual amount, invalid date and negative operation count',()=>{
 assert.throws(()=>api.createRecord({actual:10,expected:10}));
 assert.throws(()=>api.createRecord({accountId:'a',actual:'',expected:10}));
 assert.throws(()=>api.createRecord({accountId:'a',actual:10,expected:10,date:'bad-date'}));
 assert.throws(()=>api.createRecord({accountId:'a',actual:10,expected:10,operationCount:-1}));
});
test('returns the latest reconciliation for one account without changing other records',()=>{
 const records=[{accountId:'a',date:'2026-01-01'},{accountId:'a',date:'2026-02-01'},{accountId:'b',date:'2026-03-01'}];
 assert.equal(api.latestByAccount(records,'a').date,'2026-02-01');
 assert.equal(records[0].date,'2026-01-01');
});

test('counts only operations that affect the selected account',()=>{
 const rows=[{accountId:'a',kind:'income',n:1},{accountId:'b',kind:'expense',n:2},{type:'transfer',from:'a',to:'b',amount:3},{type:'transfer',from:'c',to:'d',amount:4}];
 assert.equal(api.countAccountOperations('a',rows),2);
 assert.equal(api.countAccountOperations('b',rows),2);
});

test('reconciliation uses the same cent-accurate ledger and recognizes legacy income types',()=>{
 const account={id:'cash',openingBalance:100};
 const ops=[{accountId:'cash',type:'income',amount:8000},{accountId:'cash',type:'expense',amount:25}];
 assert.equal(api.calculatedBalance(account,ops),8075);
});
