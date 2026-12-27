const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/reconciliation.js');

test('calculates account balance from opening amount, operations and transfers',()=>{
 const account={id:'a',opening:100};
 const ops=[{accountId:'a',kind:'income',n:50},{accountId:'a',kind:'expense',n:20},{type:'transfer',from:'a',to:'b',amount:10}];
 assert.equal(api.calculatedBalance(account,ops),120);
});
test('creates a transparent reconciliation record without changing source values',()=>{
 const input={id:'r1',accountId:'a',expected:120,actual:115,note:'Комісія'};
 const before=JSON.stringify(input),record=api.createRecord(input);
 assert.equal(record.difference,-5);assert.equal(JSON.stringify(input),before);
});
test('rejects missing account and invalid actual balance',()=>{
 assert.throws(()=>api.createRecord({actual:10,expected:10}));
 assert.throws(()=>api.createRecord({accountId:'a',actual:-1,expected:10}));
});
test('returns the latest reconciliation for one account',()=>{
 const records=[{accountId:'a',date:'2026-01-01'},{accountId:'a',date:'2026-02-01'},{accountId:'b',date:'2026-03-01'}];
 assert.equal(api.latestByAccount(records,'a').date,'2026-02-01');
});
