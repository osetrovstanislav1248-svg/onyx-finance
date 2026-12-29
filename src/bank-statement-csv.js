/* OSETR — generic CSV statement parser. Parsing only: no ledger writes or network access. */
(function(root){
 'use strict';
 function parseCsv(text,delimiter){
  if(typeof text!=='string'||text.length>5_000_000)throw new TypeError('CSV-файл має бути текстом до 5 МБ.');
  const sample=text.slice(0,8192),counts=[',',';','\t'].map(d=>({d,n:(sample.match(new RegExp(d==='\t'?'\\t':d===';'?';':',','g'))||[]).length}));
  const sep=delimiter||counts.sort((a,b)=>b.n-a.n)[0].d,rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++}else if(ch==='"')quoted=false;else cell+=ch;continue}
   if(ch==='"'&&cell===''){quoted=true;continue}
   if(ch===sep){row.push(cell);cell='';continue}
   if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(v=>v.trim()!==''))rows.push(row);row=[];continue}
   cell+=ch;
  }
  if(quoted)throw new Error('CSV містить незакриті лапки.');
  row.push(cell);if(row.some(v=>v.trim()!==''))rows.push(row);
  if(!rows.length)throw new Error('CSV-файл порожній.');
  const headers=rows.shift().map((v,i)=>{const h=v.replace(/^\uFEFF/,'').trim();return h||('Колонка '+(i+1))});
  if(new Set(headers.map(x=>x.toLocaleLowerCase())).size!==headers.length)throw new Error('CSV містить повторювані назви колонок.');
  return {headers,rows:rows.map(r=>headers.map((_,i)=>String(r[i]??''))),delimiter:sep};
 }
 function parseDate(value){
  const s=String(value||'').trim();let m;
  if((m=/^(\d{2})[.\/-](\d{2})[.\/-](\d{4})$/.exec(s)))return new Date(Date.UTC(+m[3],+m[2]-1,+m[1],12)).toISOString();
  const d=new Date(s);if(!Number.isFinite(d.getTime()))throw new TypeError('Некоректна дата: '+s);
  return d.toISOString();
 }
 function parseAmount(value){
  let s=String(value??'').trim().replace(/[\s\u00a0]/g,'').replace(/[₴$€£]/g,'');
  if(!s)throw new TypeError('Порожня сума.');
  if(s.includes(',')&&s.includes('.')){if(s.lastIndexOf(',')>s.lastIndexOf('.'))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'')}
  else if(s.includes(','))s=s.replace(',','.');
  const n=Number(s);if(!Number.isFinite(n)||n===0)throw new TypeError('Некоректна або нульова сума: '+value);
  return n;
 }
 function mapRows(parsed,mapping,options){
  if(!parsed||!Array.isArray(parsed.headers)||!Array.isArray(parsed.rows))throw new TypeError('Некоректна таблиця CSV.');
  const m=mapping||{},o=options||{},idx=key=>{const n=parsed.headers.indexOf(key);if(n<0)throw new TypeError('Не зіставлено колонку: '+key);return n};
  const dateI=idx(m.date),amountI=idx(m.amount),descriptionI=idx(m.description),currency=String(o.currency||'').toUpperCase(),exponent=Number(o.currencyExponent);
  if(!/^[A-Z]{3}$/.test(currency))throw new TypeError('Вкажи буквений код валюти ISO 4217.');
  if(!Number.isInteger(exponent)||exponent<0||exponent>4)throw new TypeError('Вкажи точність валюти від 0 до 4.');
  const idI=m.externalId?idx(m.externalId):-1,accountI=m.externalAccount?idx(m.externalAccount):-1,seen=new Map();
  const result=parsed.rows.map((r,i)=>{
   const date=parseDate(r[dateI]),amount=parseAmount(r[amountI]),description=String(r[descriptionI]||'').trim();
   if(!description)throw new TypeError('Рядок '+(i+2)+': відсутній опис операції.');
   const factor=10**exponent,minor=Math.round(Math.abs(amount)*factor)*(amount<0?-1:1);
   if(!Number.isSafeInteger(minor)||minor===0)throw new TypeError('Рядок '+(i+2)+': сума виходить за межі точності.');
   const account=accountI>=0?String(r[accountI]||'').trim():'default',external=idI>=0?String(r[idI]||'').trim():'';
   const fingerprint=[date,minor,currency,description,account].join('|'),occurrence=(seen.get(fingerprint)||0)+1;seen.set(fingerprint,occurrence);
   return {rowNumber:i+2,bookingDate:date,status:'booked',amountMinor:minor,currency,currencyExponent:exponent,description,externalAccountId:account||'default',externalTransactionId:external||'csv-'+fingerprint+'-'+occurrence,kind:minor<0?'expense':'income'};
  });
  return result;
 }
 root.OSETRBankCsv=Object.freeze({parseCsv,mapRows});
 if(typeof module!=='undefined'&&module.exports)module.exports=root.OSETRBankCsv;
})(typeof globalThis!=='undefined'?globalThis:this);
