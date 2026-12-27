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
 function history(operations,budgets,endMonth,count=6){
  if(!/^\d{4}-\d{2}$/.test(String(endMonth||''))||monthKey(endMonth+'-01')!==endMonth)return [];
  const size=Math.max(1,Math.min(24,Math.floor(Number(count)||6))),[year,month]=endMonth.split('-').map(Number),months=[];
  for(let i=size-1;i>=0;i--){const d=new Date(year,month-1-i,1);months.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'))}
  const ops=Array.isArray(operations)?operations:[],limits=Array.isArray(budgets)?budgets:[];
  return months.map(key=>{
   const grouped=new Map();
   for(const op of ops){
    if(!op||op.type==='transfer'||(op.kind||op.k)!=='expense'||monthKey(op.date)!==key)continue;
    const amount=Number(op.n??op.amount);if(!Number.isFinite(amount)||amount<=0)continue;
    const category=String(op.c||op.category||'Без категорії').trim()||'Без категорії',currency=String(op.currency||'UAH').toUpperCase(),id=category.toLocaleLowerCase('uk-UA')+'|'+currency;
    const row=grouped.get(id)||{category,currency,spent:0,operations:0};row.spent+=amount;row.operations++;grouped.set(id,row);
   }
   const categories=[...grouped.values()].sort((a,b)=>b.spent-a.spent),byCurrency=new Map();
   for(const row of categories){const v=byCurrency.get(row.currency)||{currency:row.currency,spent:0,limit:0,categories:0};v.spent+=row.spent;v.categories++;byCurrency.set(row.currency,v)}
   for(const budget of limits.filter(x=>x&&x.month===key)){const c=String(budget.currency||'UAH').toUpperCase(),v=byCurrency.get(c)||{currency:c,spent:0,limit:0,categories:0};const n=Number(budget.limit);if(Number.isFinite(n)&&n>0)v.limit+=n;byCurrency.set(c,v)}
   return {month:key,currencies:[...byCurrency.values()].sort((a,b)=>a.currency.localeCompare(b.currency)),categories};
  });
 }
 function risingCategories(operations,endMonth,count=3,excludeEndMonth=false){
  if(!/^\d{4}-\d{2}$/.test(String(endMonth||''))||monthKey(endMonth+'-01')!==endMonth)return [];
  const size=Math.max(3,Math.min(12,Math.floor(Number(count)||3))),[year,month]=endMonth.split('-').map(Number),end=new Date(year,month-1-(excludeEndMonth?1:0),1),months=[];
  for(let i=size-1;i>=0;i--){const d=new Date(end.getFullYear(),end.getMonth()-i,1);months.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'))}
  const totals=new Map();
  for(const op of Array.isArray(operations)?operations:[]){
   if(!op||op.type==='transfer'||(op.kind||op.k)!=='expense')continue;
   const key=monthKey(op.date);if(!months.includes(key))continue;
   const amount=Number(op.n??op.amount);if(!Number.isFinite(amount)||amount<=0)continue;
   const category=String(op.c||op.category||'Без категорії').trim()||'Без категорії',currency=String(op.currency||'UAH').toUpperCase(),id=category.toLocaleLowerCase('uk-UA')+'|'+currency;
   const row=totals.get(id)||{category,currency,values:Object.fromEntries(months.map(m=>[m,0]))};row.values[key]+=amount;totals.set(id,row);
  }
  return [...totals.values()].map(row=>{
   const values=months.map(m=>row.values[m]),growthPct=values[0]>0?(values[values.length-1]/values[0]-1)*100:null;
   return {...row,months,amounts:values,growthPct};
  }).filter(row=>row.amounts.every(x=>x>0)&&row.amounts.slice(1).every((x,i)=>x>row.amounts[i])&&row.growthPct>=10)
   .sort((a,b)=>b.growthPct-a.growthPct);
 }
 function recommendations(operations,targetMonth){
  if(!/^[0-9]{4}-[0-9]{2}$/.test(String(targetMonth||''))||monthKey(targetMonth+'-01')!==targetMonth)return [];
  const [year,month]=targetMonth.split('-').map(Number),d=new Date(year,month-2,1),end=monthKey(d);
  const months=history(operations,[],end,3),groups=new Map();
  for(const m of months)for(const row of m.categories){const key=row.category.toLocaleLowerCase('uk-UA')+'|'+row.currency;const item=groups.get(key)||{category:row.category,currency:row.currency,amounts:[]};item.amounts.push(row.spent);groups.set(key,item)}
  return [...groups.values()].filter(x=>x.amounts.length===3).map(x=>{
   const median=[...x.amounts].sort((a,b)=>a-b)[1],raw=median*1.05;
   const step=raw>=1000?100:raw>=100?10:1;
   return {...x,targetMonth,months:months.map(m=>m.month),median,bufferPct:5,suggested:Math.ceil(raw/step)*step};
  }).sort((a,b)=>b.suggested-a.suggested);
 }
 function monthlyPlan({month,incomes=[],budgets=[],allocations=[]}={}){
  if(!/^[0-9]{4}-[0-9]{2}$/.test(String(month||''))||monthKey(month+'-01')!==month)return [];
  const totals=new Map();
  function add(rows,field,target,amountKey){for(const row of Array.isArray(rows)?rows:[]){if(!row||(field&&row.month!==month))continue;const amount=Number(row[amountKey]),currency=String(row.currency||'UAH').trim().toUpperCase();if(!/^[A-Z]{3}$/.test(currency)||!Number.isFinite(amount)||amount<0)continue;const t=totals.get(currency)||{currency,income:null,expenses:0,allocated:0};if(target==='income')t.income=(t.income??0)+amount;else t[target]+=amount;totals.set(currency,t)}}
  add(incomes,'','income','amount');add(budgets,'month','expenses','limit');add(allocations,'','allocated','amount');
  return [...totals.values()].map(t=>{const free=t.income===null?null:t.income-t.expenses;return {...t,free,remaining:free===null?null:free-t.allocated,status:free===null?'missing-income':free<0?'deficit':free<t.allocated?'overallocated':'ok'}}).sort((a,b)=>a.currency.localeCompare(b.currency));
 }
 function copyMonth(budgets,sourceMonth,targetMonth){
  if(!/^\d{4}-\d{2}$/.test(sourceMonth)||monthKey(sourceMonth+'-01')!==sourceMonth||!/^\d{4}-\d{2}$/.test(targetMonth)||monthKey(targetMonth+'-01')!==targetMonth||sourceMonth===targetMonth)return [];
  const rows=Array.isArray(budgets)?budgets:[];
  const key=b=>String(b.category||'').trim().toLocaleLowerCase('uk-UA')+'|'+String(b.currency||'UAH').toUpperCase();
  const existing=new Set(rows.filter(b=>b&&b.month===targetMonth).map(key));
  return rows.filter(b=>b&&b.month===sourceMonth&&Number.isFinite(Number(b.limit))&&Number(b.limit)>0&&!existing.has(key(b))).map(b=>({...b,month:targetMonth}));
 }
 root.ONYXBudgets={monthKey,summarize,unbudgeted,copyMonth,history,risingCategories,recommendations,monthlyPlan};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXBudgets;
})(typeof window!=='undefined'?window:globalThis);
