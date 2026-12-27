/* ONYX Finance — diversified real-world investment records. */
(function(root){
 'use strict';
 const TYPES=Object.freeze({
  etf:'ETF',stock:'Акції',bond:'Облігації',real_estate:'Комерційна нерухомість',taxi:'Авто в оренді / таксі',business:'Бізнес',deposit:'Депозит',equipment:'Обладнання',other:'Інше'
 });
 function validate(input){
  if(!input||typeof input!=='object')throw new Error('Некоректний запис інвестиції.');
  const name=String(input.name||'').trim(),type=String(input.assetType||'other');
  const currency=String(input.currency||'UAH').toUpperCase();
  const value=Number(input.value),invested=Number(input.invested),income=Number(input.income||0),costs=Number(input.costs||0);
  if(!name)throw new Error('Вкажи назву активу або проєкту.');
  if(!Object.prototype.hasOwnProperty.call(TYPES,type))throw new Error('Невідомий тип інвестиції.');
  if(!/^[A-Z]{3}$/.test(currency))throw new Error('Перевір валюту.');
  for(const [label,n] of [['Поточна оцінка',value],['Вкладено',invested],['Отриманий дохід',income],['Додаткові витрати',costs]])if(!Number.isFinite(n)||n<0)throw new Error(label+' має бути невід’ємною сумою.');
  const url=String(input.url||'').trim();
  if(url){let parsed;try{parsed=new URL(url)}catch(e){throw new Error('Посилання має бути повною адресою https:// або http://.')}if(!['http:','https:'].includes(parsed.protocol))throw new Error('Дозволені лише http:// та https:// посилання.')}
  return {id:String(input.id||''),name,assetType:type,currency,value,invested,income,costs,linkedAccountId:input.linkedAccountId?String(input.linkedAccountId):null,ticker:String(input.ticker||'').trim().toUpperCase(),units:input.units==null||input.units===''?null:Number(input.units),broker:String(input.broker||'').trim(),url,notes:String(input.notes||'').trim(),updatedAt:String(input.updatedAt||new Date().toISOString().slice(0,10)),valueMinor:Math.round(value*100)};
 }
 function performance(item){
  const value=Number(item&&item.value)||0,invested=Number(item&&item.invested)||0,income=Number(item&&item.income)||0,costs=Number(item&&item.costs)||0;
  const profit=value+income-costs-invested;
  return {profit,returnPct:invested>0?profit/invested*100:null,totalValue:value};
 }
 function summarize(items){
  const list=Array.isArray(items)?items:[];
  return {count:list.length,invested:list.reduce((s,x)=>s+(Number(x.invested)||0),0),currentValue:list.reduce((s,x)=>s+(Number(x.value)||0),0),income:list.reduce((s,x)=>s+(Number(x.income)||0),0),costs:list.reduce((s,x)=>s+(Number(x.costs)||0),0),profit:list.reduce((s,x)=>s+performance(x).profit,0)};
 }
 const api=Object.freeze({TYPES,validate,performance,summarize});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.ONYXInvestments=api;
})(typeof globalThis!=='undefined'?globalThis:this);
