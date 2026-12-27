/* ONYX Finance — local income/expense analytics. */
(function(root){
 'use strict';
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}/.test(s)&&!Number.isNaN(Date.parse(s));
 const monthKey=s=>validDate(s)?s.slice(0,7):null;
 function summarize(operations,options={}){
  const rows=Array.isArray(operations)?operations:[];
  const rates=options.ratesToUSD&&typeof options.ratesToUSD==='object'?options.ratesToUSD:{};
  const target=String(options.currency||'UAH').toUpperCase();
  const targetRate=target==='USD'?1:Number(rates[target]);
  const from=options.from||'0000-01-01',to=options.to||'9999-12-31';
  const accountCurrencies=options.accountCurrencies||{};
  const result={currency:target,income:0,expense:0,net:0,savingsRate:null,operations:0,excluded:0,missingRates:[],categories:[],months:[]};
  if(!Number.isFinite(targetRate)||targetRate<=0){result.error='Немає надійного курсу для валюти звіту.';return result}
  const categories=new Map(),months=new Map();
  for(const op of rows){
   if(!op||op.type==='transfer'||!['income','expense'].includes(op.kind||op.k))continue;
   const kind=op.kind||op.k,date=String(op.date||'').slice(0,10);
   if(!validDate(date)||date<from||date>to)continue;
   const amount=Number(op.n??op.amount);
   if(!Number.isFinite(amount)||amount<0){result.excluded++;continue}
   const currency=String(op.currency||accountCurrencies[op.accountId]||'UAH').toUpperCase();
   const rate=currency==='USD'?1:Number(rates[currency]);
   if(!Number.isFinite(rate)||rate<=0){result.missingRates.push(currency);result.excluded++;continue}
   const converted=amount*rate/targetRate;
   if(kind==='income')result.income+=converted;else{
    result.expense+=converted;
    const category=String(op.c||op.category||'Без категорії').trim()||'Без категорії';
    const bucket=categories.get(category)||{category,amount:0,operations:0};bucket.amount+=converted;bucket.operations++;categories.set(category,bucket);
   }
   const key=monthKey(date),bucket=months.get(key)||{month:key,income:0,expense:0};
   bucket[kind]+=converted;months.set(key,bucket);result.operations++;
  }
  // Keep zero-activity months visible so trends and savings consistency do not hide gaps.
  const datedMonths=[...months.keys()].sort();
  const firstMonth=from.startsWith('0000')?(datedMonths[0]||null):from.slice(0,7);
  const lastMonth=to.slice(0,7);
  if(firstMonth&&/^\\d{4}-\\d{2}$/.test(firstMonth)&&/^\\d{4}-\\d{2}$/.test(lastMonth)){
   let year=Number(firstMonth.slice(0,4)),month=Number(firstMonth.slice(5,7));
   const endYear=Number(lastMonth.slice(0,4)),endMonth=Number(lastMonth.slice(5,7));
   for(let guard=0;guard<1200&&(year<endYear||(year===endYear&&month<=endMonth));guard++){
    const key=String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0');
    if(!months.has(key))months.set(key,{month:key,income:0,expense:0});
    month++;if(month===13){month=1;year++}
   }
  }
  result.net=result.income-result.expense;
  result.savingsRate=result.income>0?result.net/result.income*100:null;
  result.categories=[...categories.values()].sort((a,b)=>b.amount-a.amount);
  result.months=[...months.values()].sort((a,b)=>a.month.localeCompare(b.month));
  result.missingRates=[...new Set(result.missingRates)].sort();
  return result;
 }
 function periodRange(period,now=new Date()){
  const end=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const format=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  if(period==='all')return {from:'0000-01-01',to:format(end)};
  const months=Math.max(1,Math.min(120,Number(period)||1));
  const start=new Date(end.getFullYear(),end.getMonth()-months+1,1);
  return {from:start.getFullYear()+'-'+String(start.getMonth()+1).padStart(2,'0')+'-01',to:end.getFullYear()+'-'+String(end.getMonth()+1).padStart(2,'0')+'-'+String(end.getDate()).padStart(2,'0')};
 }
 function previousPeriodRange(range){
  if(!range||!/^\d{4}-\d{2}-\d{2}$/.test(range.from)||!/^\d{4}-\d{2}-\d{2}$/.test(range.to)||range.from.startsWith('0000'))return null;
  const start=Date.parse(range.from+'T00:00:00Z'),end=Date.parse(range.to+'T00:00:00Z');
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return null;
  const duration=Math.round((end-start)/86400000)+1;
  const previousTo=new Date(start-86400000).toISOString().slice(0,10);
  const previousFrom=new Date(start-duration*86400000).toISOString().slice(0,10);
  return {from:previousFrom,to:previousTo};
 }
 const api=Object.freeze({summarize,periodRange,previousPeriodRange});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.ONYXAnalytics=api;
})(typeof globalThis!=='undefined'?globalThis:this);
