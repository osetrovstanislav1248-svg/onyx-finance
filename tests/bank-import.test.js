const test=require('node:test');
const assert=require('node:assert/strict');
const bank=require('../src/bank-import.js');
const context={providerId:'monobank',connectionId:'conn-1',importedAt:'2026-12-29T10:00:00.000Z'};
const row=(overrides={})=>({externalAccountId:'acct-1',externalTransactionId:'tx-1',status:'booked',bookingDate:'2026-12-28T10:00:00.000Z',amountMinor:-12345,currency:'UAH',currencyExponent:2,description:'Оплата магазину',...overrides});
test('normalizes signed minor-unit transactions without guessing currency precision',()=>{const r=bank.normalizeTransaction(row(),context);assert.equal(r.id,'monobank:conn-1:acct-1:tx-1');assert.equal(r.amountMinor,-12345);assert.equal(r.currencyExponent,2);assert.equal(r.source,'bank-import');assert.equal(r.userReviewed,false)});
test('supports zero- and three-decimal currencies when exponent is explicit',()=>{assert.equal(bank.normalizeTransaction(row({currency:'JPY',currencyExponent:0}),context).currencyExponent,0);assert.equal(bank.normalizeTransaction(row({currency:'KWD',currencyExponent:3}),context).currencyExponent,3)});
test('rejects missing precision, malformed currency, zero amount and missing identifiers',()=>{for(const bad of [row({currencyExponent:undefined}),row({currency:'USDT'}),row({amountMinor:0}),row({externalTransactionId:''}),row({status:'cancelled'}),row({bookingDate:'not-a-date'})])assert.throws(()=>bank.normalizeTransaction(bad,context));assert.throws(()=>bank.normalizeTransaction(row(),{}))});
test('deduplicates transaction IDs within the same connection',()=>{const r=bank.prepareImport([],[row(),row({description:'Повтор'})],context);assert.equal(r.additions.length,1);assert.equal(r.duplicates.length,1)});
test('pending-to-booked update preserves user mapping and review metadata',()=>{const p=bank.normalizeTransaction(row({status:'pending'}),context);p.linkedAccountId='cash';p.categoryId='food';p.userReviewed=true;p.reviewedAt='2026-12-28T12:00:00.000Z';const r=bank.prepareImport([p],[row({status:'booked'})],context);assert.equal(r.updates.length,1);assert.equal(r.updates[0].status,'booked');assert.equal(r.updates[0].linkedAccountId,'cash');assert.equal(r.updates[0].categoryId,'food');assert.equal(r.updates[0].userReviewed,true)});
test('keeps the same bank transaction distinct across separate user connections',()=>{const a=bank.normalizeTransaction(row(),context);const b=bank.normalizeTransaction(row(),{...context,connectionId:'conn-2'});assert.notEqual(a.id,b.id);const r=bank.prepareImport([a],[row()],{...context,connectionId:'conn-2'});assert.equal(r.additions.length,1);assert.equal(r.duplicates.length,0)});

test('scopes duplicate detection by external account while preserving legacy local account keys',()=>{
 const first=bank.normalizeTransaction(row(),context);
 const second=bank.normalizeTransaction(row(),{...context});
 assert.equal(first.id,second.id);
 const otherAccount=bank.prepareImport([first],[row({externalAccountId:'acct-2'})],context);
 assert.equal(otherAccount.additions.length,1);assert.equal(otherAccount.duplicates.length,0);
 const legacy={...first,id:'monobank:conn-1:tx-1',externalAccountId:'default',accountId:'cash-1'};
 const sameLegacy=bank.prepareImport([legacy],[row({externalAccountId:'local-cash-1'})],context);
 assert.equal(sameLegacy.additions.length,0);assert.equal(sameLegacy.duplicates.length,1);
});
