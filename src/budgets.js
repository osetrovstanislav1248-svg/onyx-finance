/* ONYX Finance — monthly category budget calculations. */
(function(root){
 'use strict';
 function monthKey(value){const d=value instanceof Date?value:new Date(value);if(!Number.isFinite(d.getTime()))return null;return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
 function summarize(operations,budgets,month){
  const rows=(Array.isArray(budgets)?budgets:[]).filter(b=>b&&b.month===month).map(b=>{
   const currency=String(b.currency||'UAH').toUpperCase(),category=String(b.category||'').trim().toLocaleLowerCase('uk-UA');
   const spent=(Array.isArray(operations)?operations:[]).reduce((sum,o)=>{
    if(!o||o.type==='transfer'||(o.kind||o.k)!=='expense'||!category)return sum;
    if(String(o.currency||'UAH').toUpperCase()!==currency)return sum;
    if(String(o.c||'').trim().toLocaleLowerCase('uk-UA')!==category)return sum;
    if(monthKey(o.date)!==month)return sum;
    const n=Number(o.n);return Number.isFinite(n)&&n>0?sum+n:sum;
   },0);
   const limit=Number(b.limit),valid=Number.isFinite(limit)&&limit>0;
   return {...b,currency,spent,remaining:valid?limit-spent:null,progress:valid?spent/limit*100:null,status:!valid?'invalid':spent>=limit?'over':spent>=limit*.8?'warning':'ok'};
  });
  return rows;
 }
 root.ONYXBudgets={monthKey,summarize};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXBudgets;
})(typeof window!=='undefined'?window:globalThis);
