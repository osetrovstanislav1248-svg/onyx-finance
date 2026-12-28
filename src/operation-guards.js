/* ONYX Finance — conservative duplicate-entry guard. */
(function(root){
 'use strict';
 const WINDOW_MS=2*60*1000;
 const round=v=>{if(v==null||String(v).trim()==='')return NaN;const n=Number(v)*100;const rounded=Math.sign(n)*Math.round(Math.abs(n)+Number.EPSILON*Math.max(1,Math.abs(n)));return Number.isSafeInteger(rounded)?rounded:NaN};
 const same=(a,b)=>String(a??'')===String(b??'');
 function findRecentDuplicate(rows,candidate,now=Date.now()){
  if(!Array.isArray(rows)||!candidate)return null;
  const stamp=Date.parse(candidate.date||'');
  if(!Number.isFinite(stamp))return null;
  return rows.find(row=>{
   if(!row||!row.date||!row.id||row.id===candidate.id)return false;
   const oldStamp=Date.parse(row.date);
   if(!Number.isFinite(oldStamp)||Math.abs(stamp-oldStamp)>WINDOW_MS)return false;
   if(candidate.type==='transfer'||row.type==='transfer'){
    if(candidate.type!=='transfer'||row.type!=='transfer')return false;
    return same(row.from,candidate.from)&&same(row.to,candidate.to)&&
     same(row.sourceCurrency||row.currency,candidate.sourceCurrency||candidate.currency)&&
     same(row.destinationCurrency||row.currency,candidate.destinationCurrency||candidate.currency)&&
     round(row.sourceAmount??row.amount)===round(candidate.sourceAmount??candidate.amount)&&
     round(row.destinationAmount??row.amount)===round(candidate.destinationAmount??candidate.amount);
   }
   return same(row.kind||row.k,candidate.kind||candidate.k)&&
    same(row.accountId,candidate.accountId)&&same(row.currency,candidate.currency)&&
    same(row.c,candidate.c)&&same(row.sc,candidate.sc)&&
    round(row.n)===round(candidate.n);
  })||null;
 }
 root.ONYXOperationGuards=Object.freeze({findRecentDuplicate,windowMs:WINDOW_MS});
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXOperationGuards;
})(typeof globalThis!=='undefined'?globalThis:this);
