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
  const validParts=(year,month,day)=>{
   const d=new Date(Date.UTC(year,month-1,day,12));
   return d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day;
  };
  if((m=/^(\d{2})[.\/-](\d{2})[.\/-](\d{4})$/.exec(s))){
   const day=+m[1],month=+m[2],year=+m[3];
   if(!validParts(year,month,day))throw new TypeError('Некоректна календарна дата: '+s);
   return new Date(Date.UTC(year,month-1,day,12)).toISOString();
  }
  if((m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s))){
   const year=+m[1],month=+m[2],day=+m[3];
   if(!validParts(year,month,day))throw new TypeError('Некоректна календарна дата: '+s);
   return new Date(Date.UTC(year,month-1,day,12)).toISOString();
  }
  const d=new Date(s);
  if(!Number.isFinite(d.getTime()))throw new TypeError('Некоректна дата: '+s);
  return d.toISOString();
 }
 function parseAmountMinor(value,exponent){
  let s=String(value??'').trim().replace(/[\\s\\u00a0]/g,'').replace(/[₴$€£]/g,'');
  if(!s)throw new TypeError('Порожня сума.');
  if(s.includes(',')&&s.includes('.')){
   if(s.lastIndexOf(',')>s.lastIndexOf('.'))s=s.replace(/\\./g,'').replace(',','.');
   else s=s.replace(/,/g,'');
  }else if(s.includes(',')){
   if((s.match(/,/g)||[]).length>1&&/^[-+]?\\d{1,3}(,\\d{3})+$/.test(s))s=s.replace(/,/g,'');
   else s=s.replace(',','.');
  }else if((s.match(/\\./g)||[]).length>1&&/^[-+]?\\d{1,3}(\\.\\d{3})+$/.test(s))s=s.replace(/\\./g,'');
  const match=/^([+-]?)(\\d+)(?:\\.(\\d+))?$/.exec(s);
  if(!match)throw new TypeError('Некоректна або нульова сума: '+value);
  const fraction=match[3]||'';
  if(fraction.length>exponent&&/[^0]/.test(fraction.slice(exponent)))throw new TypeError('Сума має більше десяткових знаків, ніж підтримує валюта: '+value);
  const scale=10n**BigInt(exponent),whole=BigInt(match[2]),minor=whole*scale+BigInt((fraction.slice(0,exponent)+'0'.repeat(exponent)).slice(0,exponent)||'0');
  const signed=match[1]==='-'?-minor:minor;
  if(signed===0n||signed>BigInt(Number.MAX_SAFE_INTEGER)||signed<BigInt(Number.MIN_SAFE_INTEGER))throw new TypeError('Сума нульова або виходить за безпечний діапазон: '+value);
  return Number(signed);
 }
 function mapRows(parsed,mapping,options){
  if(!parsed||!Array.isArray(parsed.headers)||!Array.isArray(parsed.rows))throw new TypeError('Некоректна таблиця CSV.');
  const m=mapping||{},o=options||{},idx=key=>{const n=parsed.headers.indexOf(key);if(n<0)throw new TypeError('Не зіставлено колонку: '+key);return n};
  const dateI=idx(m.date),amountI=idx(m.amount),descriptionI=idx(m.description),currency=String(o.currency||'').toUpperCase(),exponent=Number(o.currencyExponent);
  if(!/^[A-Z]{3}$/.test(currency))throw new TypeError('Вкажи буквений код валюти ISO 4217.');
  if(!Number.isInteger(exponent)||exponent<0||exponent>4)throw new TypeError('Вкажи точність валюти від 0 до 4.');
  const idI=m.externalId?idx(m.externalId):-1,accountI=m.externalAccount?idx(m.externalAccount):-1,seen=new Map();
  const result=parsed.rows.map((r,i)=>{
   const date=parseDate(r[dateI]),minor=parseAmountMinor(r[amountI],exponent),description=String(r[descriptionI]||'').trim();
   if(!description)throw new TypeError('Рядок '+(i+2)+': відсутній опис операції.');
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
