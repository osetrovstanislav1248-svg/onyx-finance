/* ONYX Finance — investment metadata and transaction journal. */
(function(root){
 'use strict';
 const TYPES=Object.freeze({etf:'ETF',stock:'Акції',bond:'Облігації',real_estate:'Комерційна нерухомість',taxi:'Авто в оренді / таксі',business:'Бізнес',deposit:'Депозит',equipment:'Обладнання',other:'Інше'});
 const TX_TYPES=Object.freeze({contribution:'Додаткове вкладення',purchase:'Купівля часток',income:'Оренда / дивіденди / дохід',expense:'Ремонт / комісія / витрата',valuation:'Оновлення оцінки',sale:'Продаж'});
 function validate(input){
  if(!input||typeof input!=='object')throw new Error('Некоректний запис інвестиції.');
  const name=String(input.name||'').trim(),type=String(input.assetType||'other'),currency=String(input.currency||'UAH').toUpperCase();
  const value=Number(input.value),invested=Number(input.invested),income=Number(input.income||0),costs=Number(input.costs||0),units=input.units==null||input.units===''?null:Number(input.units);
  if(!name)throw new Error('Вкажи назву активу або проєкту.');
  if(!Object.prototype.hasOwnProperty.call(TYPES,type))throw new Error('Невідомий тип інвестиції.');
  if(!/^[A-Z]{3}$/.test(currency))throw new Error('Перевір валюту.');
  for(const [label,n] of [['Поточна оцінка',value],['Вкладено',invested],['Отриманий дохід',income],['Додаткові витрати',costs]])if(!Number.isFinite(n)||n<0)throw new Error(label+' має бути невід’ємною сумою.');
  if(units!==null&&(!Number.isFinite(units)||units<0))throw new Error('Кількість одиниць має бути невід’ємною.');
  const url=String(input.url||'').trim();if(url){let parsed;try{parsed=new URL(url)}catch(e){throw new Error('Посилання має бути повною адресою https:// або http://.')}if(!['http:','https:'].includes(parsed.protocol))throw new Error('Дозволені лише http:// та https:// посилання.')}
  return {id:String(input.id||''),name,assetType:type,currency,value,invested,income,costs,realizedProfit:Number.isFinite(Number(input.realizedProfit))?Number(input.realizedProfit):0,linkedAccountId:input.linkedAccountId?String(input.linkedAccountId):null,ticker:String(input.ticker||'').trim().toUpperCase(),units,broker:String(input.broker||'').trim(),url,notes:String(input.notes||'').trim(),updatedAt:String(input.updatedAt||new Date().toISOString().slice(0,10)),valueMinor:Math.round(value*100)};
 }
 function validateTransaction(input){
  if(!input||typeof input!=='object'||!String(input.assetId||''))throw new Error('Не вибрано інвестицію.');
  const type=String(input.type||''),amount=Number(input.amount),units=input.units==null||input.units===''?null:Number(input.units),date=String(input.date||'');
  if(!Object.prototype.hasOwnProperty.call(TX_TYPES,type))throw new Error('Невідомий тип операції.');
  if(!Number.isFinite(amount)||amount<0||(type!=='valuation'&&amount<=0))throw new Error('Сума має бути більшою за нуль.');
  if(units!==null&&(!Number.isFinite(units)||units<=0))throw new Error('Кількість часток має бути більшою за нуль.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00')))throw new Error('Вкажи коректну дату.');
  if(type==='purchase'&&!units)throw new Error('Для купівлі часток вкажи їх кількість.');
  if(type==='sale'&&units!==null&&units<=0)throw new Error('Для продажу часток вкажи коректну кількість.');
  return {id:String(input.id||''),assetId:String(input.assetId),type,amount,units,date,accountId:input.accountId?String(input.accountId):null,note:String(input.note||'').trim()};
 }
 function applyTransaction(asset,tx){
  const a={...asset},t=validateTransaction(tx);
  if(t.type==='contribution'){a.invested+=t.amount;a.value+=t.amount}
  else if(t.type==='purchase'){a.invested+=t.amount;a.value+=t.amount;a.units=(Number(a.units)||0)+t.units}
  else if(t.type==='income')a.income+=t.amount;
  else if(t.type==='expense')a.costs+=t.amount;
  else if(t.type==='valuation')a.value=t.amount;
  else if(t.type==='sale'){
   if(t.units!==null){
    const held=Number(a.units)||0;if(held<=0||t.units>held+1e-9)throw new Error('Кількість для продажу перевищує наявну.');
    const share=t.units/held,basis=a.invested*share;a.invested=Math.max(0,a.invested-basis);a.value=Math.max(0,a.value*(1-share));a.realizedProfit=(Number(a.realizedProfit)||0)+(t.amount-basis);a.units=Math.max(0,held-t.units);
   }else{a.realizedProfit=(Number(a.realizedProfit)||0)+(t.amount-a.invested);a.invested=0;a.value=0;a.units=0}
  }
  a.updatedAt=t.date;a.valueMinor=Math.round(a.value*100);return a;
 }
 function performance(item){
  const value=Number(item&&item.value)||0,invested=Number(item&&item.invested)||0,income=Number(item&&item.income)||0,costs=Number(item&&item.costs)||0,realizedProfit=Number(item&&item.realizedProfit)||0;
  const profit=value+income+realizedProfit-costs-invested;
  return {profit,returnPct:invested>0?profit/invested*100:null,totalValue:value};
 }

 function compare(items,transactions){
  const list=Array.isArray(items)?items:[],txs=Array.isArray(transactions)?transactions:[];
  return list.map(item=>{
   const invested=Number(item.invested)||0,income=Number(item.income)||0,costs=Number(item.costs)||0;
   const cash=txs.filter(t=>String(t.assetId)===String(item.id)&&['income','expense'].includes(t.type)&&Number.isFinite(Number(t.amount))&&Number(t.amount)>0);
   const dates=cash.map(t=>String(t.date)).filter(d=>/^\\d{4}-\\d{2}-\\d{2}$/.test(d)).sort();
   const netCashIncome=income-costs,trackedNetCash=cash.reduce((sum,t)=>sum+(t.type==='income'?1:-1)*Number(t.amount),0);
   const spanDays=dates.length>=2?Math.floor((Date.parse(dates[dates.length-1]+'T00:00:00Z')-Date.parse(dates[0]+'T00:00:00Z'))/86400000):0;
   const annualizedCashYieldPct=invested>0&&cash.length>=2&&spanDays>=30?(trackedNetCash/invested)*(365/spanDays)*100:null;
   const p=performance(item);
   return {id:item.id,name:item.name,assetType:item.assetType||'other',currency:item.currency||'UAH',invested,netCashIncome,cashYieldPct:invested>0?netCashIncome/invested*100:null,totalReturnPct:p.returnPct,profit:p.profit,annualizedCashYieldPct,cashEvents:cash.length,spanDays};
  }).sort((a,b)=>a.currency.localeCompare(b.currency)||((b.cashYieldPct??-Infinity)-(a.cashYieldPct??-Infinity)));
 }
 function summarize(items){const list=Array.isArray(items)?items:[];return {count:list.length,invested:list.reduce((s,x)=>s+(Number(x.invested)||0),0),currentValue:list.reduce((s,x)=>s+(Number(x.value)||0),0),income:list.reduce((s,x)=>s+(Number(x.income)||0),0),costs:list.reduce((s,x)=>s+(Number(x.costs)||0),0),profit:list.reduce((s,x)=>s+performance(x).profit,0)}}
 const api=Object.freeze({TYPES,TX_TYPES,validate,validateTransaction,applyTransaction,performance,summarize,compare});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ONYXInvestments=api;
})(typeof globalThis!=='undefined'?globalThis:this);
