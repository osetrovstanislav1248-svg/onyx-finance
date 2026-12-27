/* ONYX Finance — read-only local data integrity diagnostics. */
(function(root){
 'use strict';
 const validDate=v=>{const d=new Date(v);return v!=null&&v!==''&&Number.isFinite(d.getTime())};
 const amount=v=>Number.isFinite(Number(v));
 function auditData(data){
  const issues=[];
  const add=(severity,code,message,entity,index)=>issues.push({severity,code,message,entity,index});
  if(!data||typeof data!=='object'){return {checkedAt:new Date().toISOString(),summary:{errors:1,warnings:0,info:0},issues:[{severity:'error',code:'invalid-data',message:'Дані застосунку не є коректним об’єктом.'}]};}
  const accounts=Array.isArray(data.accounts)?data.accounts:[];
  const ops=Array.isArray(data.ops)?data.ops:[];
  const assets=Array.isArray(data.assets)?data.assets:[];
  const accountIds=new Map();
  accounts.forEach((a,i)=>{
   if(!a||typeof a!=='object'){add('error','invalid-account','Запис рахунку має некоректний формат.','account',i);return;}
   const id=String(a.id??'');
   if(!id)add('error','missing-account-id','У рахунку відсутній ідентифікатор.','account',i);
   else if(accountIds.has(id))add('error','duplicate-account-id','Повторюється ідентифікатор рахунку: '+id+'.','account',i);
   else accountIds.set(id,i);
   const opening=a.openingBalanceMinor!=null?a.openingBalanceMinor:a.opening;
   if(opening!=null&&!amount(opening))add('error','invalid-opening-balance','Некоректний початковий залишок рахунку.','account',i);
   if(a.currency&&!/^[A-Z]{3}$/.test(String(a.currency)))add('warning','invalid-account-currency','Нестандартний код валюти рахунку: '+String(a.currency)+'.','account',i);
  });
  const seenOps=new Map();
  ops.forEach((o,i)=>{
   if(!o||typeof o!=='object'){add('error','invalid-operation','Операція має некоректний формат.','operation',i);return;}
   const id=String(o.id??'');
   if(id&&seenOps.has(id))add('warning','duplicate-operation-id','Повторюється ідентифікатор операції: '+id+'. Перевір, чи це дубль.','operation',i);
   else if(id)seenOps.set(id,i);
   if(!validDate(o.date))add('warning','invalid-operation-date','В операції відсутня або некоректна дата.','operation',i);
   if(o.type==='transfer'){
    const from=String(o.from??''),to=String(o.to??'');
    if(!from||!to||from===to)add('error','invalid-transfer-accounts','Переказ має містити два різні рахунки.','operation',i);
    if(from&&!accountIds.has(from))add('warning','missing-transfer-source','Рахунок списання переказу не знайдений: '+from+'.','operation',i);
    if(to&&!accountIds.has(to))add('warning','missing-transfer-destination','Рахунок зарахування переказу не знайдений: '+to+'.','operation',i);
    const a=Number(o.sourceAmount??o.amount??o.n),b=Number(o.destinationAmount??o.amount??o.n);
    if(!Number.isFinite(a)||a<=0||!Number.isFinite(b)||b<=0)add('error','invalid-transfer-amount','Сума переказу має бути додатною та коректною.','operation',i);
    const sc=o.sourceCurrency||o.currency,dc=o.destinationCurrency||o.currency;
    if(sc&&dc&&sc===dc&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)>0.005)add('warning','same-currency-transfer-mismatch','Переказ в одній валюті має різні суми списання та зарахування.','operation',i);
   }else{
    const kind=o.kind||o.k;
    if(!['income','expense'].includes(kind))add('error','invalid-operation-kind','Невідомий тип операції: '+String(kind)+'.','operation',i);
    if(!amount(o.n)||Number(o.n)<=0)add('error','invalid-operation-amount','Сума доходу або витрати має бути більшою за нуль.','operation',i);
    if(!String(o.c??'').trim())add('warning','missing-operation-category','В операції не вказана категорія.','operation',i);
    const accountId=String(o.accountId??'');
    if(!accountId||!accountIds.has(accountId))add('warning','missing-operation-account','Рахунок операції не знайдений або не вказаний.','operation',i);
   }
   const currency=o.currency;
   if(currency&&!/^[A-Z]{3}$/.test(String(currency)))add('warning','invalid-operation-currency','Некоректний код валюти операції.','operation',i);
  });
  assets.forEach((a,i)=>{
   if(!a||typeof a!=='object'){add('error','invalid-asset','Актив має некоректний формат.','asset',i);return;}
   if(!String(a.name??'').trim())add('warning','missing-asset-name','В активу немає назви.','asset',i);
   if(!amount(a.value)||Number(a.value)<0)add('error','invalid-asset-value','Вартість активу має бути невід’ємною числовою сумою.','asset',i);
   if(a.currency&&!/^[A-Z]{3}$/.test(String(a.currency)))add('warning','invalid-asset-currency','Некоректний код валюти активу.','asset',i);
  });
  const summary={errors:issues.filter(x=>x.severity==='error').length,warnings:issues.filter(x=>x.severity==='warning').length,info:issues.filter(x=>x.severity==='info').length};
  return {checkedAt:new Date().toISOString(),summary,issues};
 }
 const api=Object.freeze({auditData});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.ONYXDataIntegrity=api;
})(typeof globalThis!=='undefined'?globalThis:this);
