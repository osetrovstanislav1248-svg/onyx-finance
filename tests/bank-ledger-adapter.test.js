const test=require('node:test');
const assert=require('node:assert/strict');
const adapter=require('../src/bank-ledger-adapter.js');
const account={id:'acc-1',name:'Основна картка',currency:'UAH'};
const tx={id:'monobank:conn-1:tx-1',status:'booked',amountMinor:-12345,currency:'UAH',currencyExponent:2,bookingDate:'2026-12-28T12:00:00.000Z',description:'Покупка',userReviewed:true,reviewedAt:'2026-12-29T12:00:00.000Z'};
test('converts reviewed bank expense into the exact OSETR ledger schema',()=>{
 const op=adapter.toLedgerOperation(tx,{account,category:'Продукти та супермаркет'});
 assert.equal(op.id,tx.id);assert.equal(op.n,123.45);assert.equal(op.amountMinor,12345);
 assert.equal(op.bankAmountMinor,-12345);assert.equal(op.bankCurrencyExponent,2);
 assert.equal(op.kind,'expense');assert.equal(op.k,'expense');assert.equal(op.c,'Продукти та супермаркет');
 assert.equal(op.accountId,account.id);assert.equal(op.currency,'UAH');assert.equal(op.userReviewed,true);
});
test('handles zero-decimal currencies while preserving the ledger two-decimal scale',()=>{
 const op=adapter.toLedgerOperation({...tx,currency:'JPY',currencyExponent:0,amountMinor:-123},{account:{id:'jpy',currency:'JPY'},category:'Побут і товари для дому'});
 assert.equal(op.n,123);assert.equal(op.amountMinor,12300);
});
test('rejects values with precision beyond the two-decimal OSETR ledger',()=>{
 assert.throws(()=>adapter.toLedgerOperation({...tx,currency:'KWD',currencyExponent:3,amountMinor:-1234},{account:{id:'kwd',currency:'KWD'},category:'Продукти та супермаркет'}),/понад 2 знаки/);
});
test('rejects currency mismatch, income, pending, invalid account and missing category',()=>{
 assert.throws(()=>adapter.toLedgerOperation(tx,{account:{id:'usd',currency:'USD'},category:'Їжа'}),/не збігається/);
 assert.throws(()=>adapter.toLedgerOperation({...tx,amountMinor:100},{account,category:'Їжа'}),/від’ємну суму/);
 assert.throws(()=>adapter.toLedgerOperation({...tx,status:'pending'},{account,category:'Їжа'}),/проведені/);
 assert.throws(()=>adapter.toLedgerOperation(tx,{account:{},category:'Їжа'}),/чинний рахунок/);
 assert.throws(()=>adapter.toLedgerOperation(tx,{account,category:''}),/категорію/);
});
test('rejects malformed dates and unsafe minor-unit amounts',()=>{
 assert.throws(()=>adapter.toLedgerOperation({...tx,bookingDate:'bad'},{account,category:'Їжа'}),/дата/);
 assert.throws(()=>adapter.toLedgerOperation({...tx,amountMinor:-Number.MAX_SAFE_INTEGER-1},{account,category:'Їжа'}),/від’ємну суму/);
});
