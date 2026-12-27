/* ONYX Finance — account reconciliation records. */
(function(root){
 'use strict';
 function calculatedBalance(account,operations){
  if(!account||typeof account!=='object')throw new Error('Рахунок не знайдений.');
  let balance=Number(account.opening)||0;
  for(const op of Array.isArray(operations)?operations:[]){
   if(op.type==='transfer'){
    if(op.from===account.id)balance-=Number(op.sourceAmount??op.amount??op.n)||0;
    if(op.to===account.id)balance+=Number(op.destinationAmount??op.amount??op.n)||0;
   }else if(op.accountId===account.id)balance+=(op.kind||op.k)==='income'?Number(op.n)||0:-(Number(op.n)||0);
  }
  return balance;
 }
 function createRecord(input){
  const actual=Number(input&&input.actual),expected=Number(input&&input.expected);
  if(!input||!String(input.accountId||''))throw new Error('Не вибрано рахунок.');
  if(!Number.isFinite(actual)||actual<0||!Number.isFinite(expected))throw new Error('Перевір фактичний залишок.');
  return {id:String(input.id||''),accountId:String(input.accountId),date:String(input.date||new Date().toISOString()),expected,actual,difference:actual-expected,note:String(input.note||'').trim()};
 }
 function latestByAccount(records,accountId){return (Array.isArray(records)?records:[]).filter(x=>x&&String(x.accountId)===String(accountId)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0]||null}
 const api=Object.freeze({calculatedBalance,createRecord,latestByAccount});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.ONYXReconciliation=api;
})(typeof globalThis!=='undefined'?globalThis:this);
