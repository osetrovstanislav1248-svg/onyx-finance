/* OSETR — provider-neutral, review-first bank statement import. No API calls or ledger writes. */
(function(root){
 'use strict';
 const CURRENCY=/^[A-Z]{3}$/;
 const validDate=v=>v!=null&&v!==''&&Number.isFinite(Date.parse(v));
 function required(value,label){const text=String(value??'').trim();if(!text)throw new TypeError(label+' обов’язковий.');return text}
 function normalizeTransaction(input,context){
  const x=input||{},ctx=context||{};
  const providerId=required(ctx.providerId,'Банк'),connectionId=required(ctx.connectionId,'Підключення');
  const externalAccountId=required(x.externalAccountId,'Зовнішній рахунок'),externalTransactionId=required(x.externalTransactionId,'ID банківської операції');
  const currency=String(x.currency||'').trim().toUpperCase();
  if(!CURRENCY.test(currency))throw new TypeError('Потрібен буквений код валюти ISO 4217.');
  const exponent=Number(x.currencyExponent);
  if(!Number.isInteger(exponent)||exponent<0||exponent>4)throw new TypeError('Потрібна підтверджена кількість десяткових знаків валюти (0–4).');
  const amountMinor=Number(x.amountMinor);
  if(!Number.isSafeInteger(amountMinor)||amountMinor===0)throw new TypeError('Сума має бути ненульовим цілим числом у мінімальних одиницях.');
  const status=String(x.status||'');
  if(!['pending','booked'].includes(status))throw new TypeError('Невідомий статус банківської операції.');
  if(!validDate(x.bookingDate||x.valueDate))throw new TypeError('Потрібна коректна дата операції.');
  const description=String(x.description||'').trim().slice(0,500);
  if(!description)throw new TypeError('Опис банківської операції відсутній.');
  return {id:[providerId,connectionId,externalAccountId,externalTransactionId].join(':'),providerId,connectionId,externalAccountId,externalTransactionId,status,
   bookingDate:x.bookingDate?new Date(x.bookingDate).toISOString():null,valueDate:x.valueDate?new Date(x.valueDate).toISOString():null,
   amountMinor,currency,currencyExponent:exponent,description,counterpartyName:String(x.counterpartyName||'').trim().slice(0,200),
   reference:String(x.reference||'').trim().slice(0,200),importedAt:new Date(ctx.importedAt||Date.now()).toISOString(),
   linkedAccountId:null,categoryId:null,userReviewed:false,source:'bank-import'};
 }
 function prepareImport(existing,incoming,context){
  if(!Array.isArray(existing)||!Array.isArray(incoming))throw new TypeError('Очікуються масиви банківських операцій.');
  const known=new Map(),keyOf=row=>[row.providerId,row.connectionId,row.externalAccountId==='default'&&row.accountId!=null?'local-'+row.accountId:row.externalAccountId,row.externalTransactionId].join(':');
  for(const row of existing){if(row&&row.providerId&&row.connectionId&&row.externalTransactionId&&row.externalAccountId)known.set(keyOf(row),row)}
  const additions=[],updates=[],duplicates=[];
  for(const raw of incoming){
   const next=normalizeTransaction(raw,context),key=keyOf(next),old=known.get(key);
   if(!old){known.set(key,next);additions.push(next);continue}
   if(old.status==='pending'&&next.status==='booked'){
    const merged={...old,...next,linkedAccountId:old.linkedAccountId||null,categoryId:old.categoryId||null,userReviewed:old.userReviewed===true,reviewedAt:old.reviewedAt||null};
    updates.push(merged);known.set(key,merged);
   }else duplicates.push(next.id);
  }
  return {additions,updates,duplicates,counts:{received:incoming.length,added:additions.length,updated:updates.length,duplicates:duplicates.length}};
 }
 const api=Object.freeze({normalizeTransaction,prepareImport});
 root.OSETRBankImport=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
