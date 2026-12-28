const test=require('node:test');
const assert=require('node:assert/strict');
const guards=require('../src/operation-guards.js');
const base={id:'old',n:250,kind:'expense',c:'Їжа',sc:'Продукти',accountId:'card',currency:'UAH',date:'2026-12-27T10:00:00.000Z'};
test('detects an identical recent operation',()=>{
 assert.equal(guards.findRecentDuplicate([base],{...base,id:'new',date:'2026-12-27T10:01:00.000Z'}),base);
});
test('does not flag a similar operation outside the short time window',()=>{
 assert.equal(guards.findRecentDuplicate([base],{...base,id:'new',date:'2026-12-27T10:03:00.000Z'}),null);
});
test('does not flag a different account, category or amount',()=>{
 for(const candidate of [{...base,accountId:'cash'},{...base,c:'Транспорт'},{...base,n:251}]){
  assert.equal(guards.findRecentDuplicate([base],{...candidate,id:'new',date:'2026-12-27T10:01:00.000Z'}),null);
 }
});
test('detects identical recent transfers but keeps reverse transfers distinct',()=>{
 const transfer={id:'t1',type:'transfer',from:'a',to:'b',sourceAmount:100,destinationAmount:100,sourceCurrency:'UAH',destinationCurrency:'UAH',date:'2026-12-27T10:00:00.000Z'};
 assert.equal(guards.findRecentDuplicate([transfer],{...transfer,id:'t2',date:'2026-12-27T10:01:00.000Z'}),transfer);
 assert.equal(guards.findRecentDuplicate([transfer],{...transfer,id:'t3',from:'b',to:'a',date:'2026-12-27T10:01:00.000Z'}),null);
});

test('invalid amounts never match zero-value operations',()=>{
 const zero={...base,n:0};
 for(const n of [null,undefined,'', '  ',NaN,Infinity,Number.MAX_VALUE]) assert.equal(guards.findRecentDuplicate([zero],{...zero,id:'new',n}),null);
});
test('signed half cents compare consistently',()=>{const row={...base,n:-1.005};assert.equal(guards.findRecentDuplicate([row],{...row,id:'new',n:-1.01}),row);});
