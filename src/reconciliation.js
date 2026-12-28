/* ONYX Finance — explainable account reconciliation. */
(function(root){
 'use strict';
 const TOLERANCE=0.005;
 function calculatedBalance(account,operations){
  if(!account||typeof account!=='object'||account.id==null)throw new Error('Рахунок не знайдений.');
  let balance=Number(account.opening)||0;
  for(const op of Array.isArray(operations)?operations:[]){
   if(!op||typeof op!=='object')continue;
   if(op.type==='transfer'){
    if(String(op.from)===String(account.id))balance-=Number(op.sourceAmount??op.amount??op.n)||0;
    if(String(op.to)===String(account.id))balance+=Number(op.destinationAmount??op.amount??op.n)||0;
   }else if(String(op.accountId)===String(account.id)){
    const kind=op.kind||op.k;
    if(kind==='income')balance+=Number(op.n)||0;
    else if(kind==='expense')balance-=Number(op.n)||0;
   }
  }
  return Math.round((balance+Number.EPSILON)*100)/100;
 }
 function countAccountOperations(accountId,operations){return (Array.isArray(operations)?operations:[]).filter(op=>op&& (op.type==='transfer'?(String(op.from)===String(accountId)||String(op.to)===String(accountId)):String(op.accountId)===String(accountId))).length}
 function compare(expected,actual){
  const e=Number(expected),a=Number(actual);
  if(!Number.isFinite(e)||!Number.isFinite(a))throw new Error('Потрібні коректні суми для порівняння.');
  const difference=Math.round((a-e+Number.EPSILON)*100)/100;
  return {expected:e,actual:a,difference,status:Math.abs(difference)<TOLERANCE?'matched':'mismatch',tolerance:TOLERANCE};
 }
 function createRecord(input){
  if(!input||!String(input.accountId||''))throw new Error('Не вибрано рахунок.');
  if(input.actual==null||String(input.actual).trim()==='')throw new Error('Вкажи фактичний залишок.');
  const result=compare(input.expected,input.actual);
  const date=String(input.date||new Date().toISOString());
  if(!Number.isFinite(Date.parse(date)))throw new Error('Некоректна дата звірки.');
  const operationCount=Number(input.operationCount||0);
  if(!Number.isSafeInteger(operationCount)||operationCount<0)throw new Error('Некоректна кількість операцій.');
  return {id:String(input.id||''),accountId:String(input.accountId),date,expected:result.expected,actual:result.actual,difference:result.difference,status:result.status,operationCount,note:String(input.note||'').trim().slice(0,160)};
 }
 function latestByAccount(records,accountId){
  return (Array.isArray(records)?records:[]).filter(x=>x&&String(x.accountId)===String(accountId)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0]||null;
 }
 const api=Object.freeze({calculatedBalance,countAccountOperations,compare,createRecord,latestByAccount,TOLERANCE});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.ONYXReconciliation=api;
})(typeof globalThis!=='undefined'?globalThis:this);
