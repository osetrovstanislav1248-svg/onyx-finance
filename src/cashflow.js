/* ONYX Finance — recurring cash-flow schedule helpers. */
(function(root){
 'use strict';
 function parseDateKey(value){
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));
  if(!match)return null;
  const date=new Date(Number(match[1]),Number(match[2])-1,Number(match[3]),12,0,0,0);
  return date.getFullYear()===Number(match[1])&&date.getMonth()===Number(match[2])-1&&date.getDate()===Number(match[3])?date:null;
 }
 function dateKey(date){return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')}
 function addMonths(anchor,months){const target=new Date(anchor.getFullYear(),anchor.getMonth()+months,1,12);target.setDate(Math.min(anchor.getDate(),new Date(target.getFullYear(),target.getMonth()+1,0).getDate()));return target}
 function expandOccurrences(event,from,to,limit){
  if(!event||event.status==='cancelled'||!parseDateKey(event.date))return [];
  const start=parseDateKey(event.date),fromDate=parseDateKey(from),toDate=parseDateKey(to);
  if(!fromDate||!toDate||fromDate>toDate)return [];
  const recurrence=['weekly','monthly','yearly'].includes(event.recurrence)?event.recurrence:'none';
  const interval=Math.max(1,Math.min(12,Math.floor(Number(event.interval)||1)));
  const until=event.until?parseDateKey(event.until):null;
  if(event.until&&!until)return [];
  const end=until&&until<toDate?until:toDate,completed=new Set(Array.isArray(event.completedDates)?event.completedDates:[]);
  const max=Math.max(1,Math.min(1000,Math.floor(Number(limit)||600))),dates=[];
  const monthGap=(fromDate.getFullYear()-start.getFullYear())*12+fromDate.getMonth()-start.getMonth();
  let step=recurrence==='weekly'?Math.max(0,Math.floor((fromDate-start)/(7*interval*86400000))-1):recurrence==='monthly'?Math.max(0,Math.floor(monthGap/interval)-1):recurrence==='yearly'?Math.max(0,Math.floor(monthGap/(12*interval))-1):0;
  for(let count=0;count<max;count++,step++){
   let current;
   if(step===0)current=start;
   else if(recurrence==='weekly')current=new Date(start.getFullYear(),start.getMonth(),start.getDate()+step*7*interval,12);
   else if(recurrence==='monthly')current=addMonths(start,step*interval);
   else if(recurrence==='yearly')current=addMonths(start,step*12*interval);
   else break;
   if(current>end)break;
   if(current>=fromDate){const key=dateKey(current);if(!completed.has(key))dates.push(key)}
   if(recurrence==='none')break;
  }
  return dates;
 }
 function totalsByCurrency(items){
  const totals={};
  (Array.isArray(items)?items:[]).forEach(item=>{
   const event=item&&item.event;if(!event||event.direction==='reminder'||!['inflow','outflow'].includes(event.direction))return;
   const currency=String(event.currency||'UAH').toUpperCase(),amount=Number(event.amount);
   if(!Number.isFinite(amount)||amount<0)return;
   if(!totals[currency])totals[currency]={inflow:0,outflow:0};
   totals[currency][event.direction]+=amount;
  });
  return totals;
 }
 root.ONYXCashflow={parseDateKey,dateKey,addMonths,expandOccurrences,totalsByCurrency};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXCashflow;
})(typeof window!=='undefined'?window:globalThis);
