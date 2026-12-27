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
 function unbudgeted(operations,budgets,month){
  const rows=Array.isArray(operations)?operations:[],limits=Array.isArray(budgets)?budgets:[];
  const covered=new Set(limits.filter(b=>b&&b.month===month).map(b=>String(b.category||'').trim().toLocaleLowerCase('uk-UA')+'|'+String(b.currency||'UAH').toUpperCase()));
  const grouped=new Map();
  for(const op of rows){
   if(!op||op.type==='transfer'||(op.kind||op.k)!=='expense'||monthKey(op.date)!==month)continue;
   const amount=Number(op.n??op.amount);if(!Number.isFinite(amount)||amount<=0)continue;
   const category=String(op.c||op.category||'Без категорії').trim()||'Без категорії';
   const currency=String(op.currency||'UAH').toUpperCase(),key=category.toLocaleLowerCase('uk-UA')+'|'+currency;
   if(covered.has(key))continue;
   const item=grouped.get(key)||{category,currency,spent:0,operations:0};item.spent+=amount;item.operations++;grouped.set(key,item);
  }
  return [...grouped.values()].sort((a,b)=>b.spent-a.spent);
 }
 function copyMonth(budgets,sourceMonth,targetMonth){
  if(!/^\d{4}-\d{2}$/.test(sourceMonth)||monthKey(sourceMonth+'-01')!==sourceMonth||!/^\d{4}-\d{2}$/.test(targetMonth)||monthKey(targetMonth+'-01')!==targetMonth||sourceMonth===targetMonth)return [];
  const rows=Array.isArray(budgets)?budgets:[];
  const key=b=>String(b.category||'').trim().toLocaleLowerCase('uk-UA')+'|'+String(b.currency||'UAH').toUpperCase();
  const existing=new Set(rows.filter(b=>b&&b.month===targetMonth).map(key));
  return rows.filter(b=>b&&b.month===sourceMonth&&Number.isFinite(Number(b.limit))&&Number(b.limit)>0&&!existing.has(key(b))).map(b=>({...b,month:targetMonth}));
 }
 root.ONYXBudgets={monthKey,summarize,unbudgeted,copyMonth};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXBudgets;
})(typeof window!=='undefined'?window:globalThis);
