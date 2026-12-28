/* ONYX Finance — Wishlist calculations and safe input normalization. */
(function(root){
 'use strict';
 const STATUSES=['considering','saving','ready','purchased','cancelled'];
 const CURRENCIES=['UAH','USD','EUR','PLN','GBP'];
 function normalize(item){
  const x=item&&typeof item==='object'?item:{};
  const target=Number(x.target),saved=Number(x.saved||0);
  if(!String(x.title||'').trim())throw new TypeError('Назва бажання обов’язкова');
  if(!Number.isFinite(target)||target<=0)throw new TypeError('Вкажи коректну ціну');
  if(!Number.isFinite(saved)||saved<0)throw new TypeError('Накопичена сума має бути невід’ємною');
  if(saved>target)throw new TypeError('Накопичення не може перевищувати ціну бажання');
  const currency=CURRENCIES.includes(String(x.currency||'UAH').toUpperCase())?String(x.currency||'UAH').toUpperCase():'UAH';
  const status=STATUSES.includes(x.status)?x.status:'considering';
  let url=String(x.url||'').trim();
  if(url){try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol))throw new Error();url=u.href}catch(e){throw new TypeError('Посилання має починатися з https:// або http://')}}
  const allocations=Array.isArray(x.allocations)?x.allocations.filter(a=>a&&String(a.accountId||'')&&Number.isFinite(Number(a.amount))&&Number(a.amount)>0).map(a=>({accountId:String(a.accountId),amount:Number(a.amount)})):[];
  if(saved+allocations.reduce((sum,a)=>sum+a.amount,0)>target)throw new TypeError('Накопичення не може перевищувати ціну бажання');
  return {id:String(x.id||''),allocations,title:String(x.title).trim().slice(0,100),target,saved,currency,status,url,photo:typeof x.photo==='string'&&x.photo.startsWith('data:image/')?x.photo:'',date:x.date||'',notes:String(x.notes||'').slice(0,500),createdAt:x.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
 }
 function allocationTotal(item){return (Array.isArray(item&&item.allocations)?item.allocations:[]).reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0)}
 function totalSaved(item){return Math.max(0,Number(item&&item.saved)||0)+allocationTotal(item)}
 function progress(item){const target=Number(item&&item.target),saved=totalSaved(item);return target>0&&saved>=0?Math.max(0,Math.min(100,saved/target*100)):0}
 function remaining(item){return Math.max(0,Number(item.target)-totalSaved(item))}
 function monthlyNeeded(item,now=new Date()){if(!item.date)return null;const due=new Date(item.date+'T12:00:00');if(!Number.isFinite(due.getTime()))return null;const months=Math.max(1,(due.getFullYear()-now.getFullYear())*12+due.getMonth()-now.getMonth()+1);return remaining(item)/months}
 root.ONYXWishlist=Object.freeze({normalize,progress,remaining,monthlyNeeded,allocationTotal,totalSaved,statuses:STATUSES});
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXWishlist;
})(typeof globalThis!=='undefined'?globalThis:this);
