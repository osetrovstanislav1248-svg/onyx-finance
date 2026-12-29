/* OSETR — reviewed bank transaction to ledger adapter. Ledger precision is 2 decimals. */
(function(root){
 'use strict';
 function toLedgerOperation(transaction,options){
  const x=transaction||{},o=options||{},account=o.account||{};
  const category=String(o.category||'').trim(),currency=String(x.currency||'').toUpperCase();
  if(account.id==null||String(account.id)==='')throw new TypeError('Потрібен чинний рахунок OSETR.');
  if(String(account.currency||'UAH').toUpperCase()!==currency)throw new TypeError('Валюта операції не збігається з валютою рахунку.');
  if(x.status!=='booked')throw new TypeError('До історії можна додавати лише проведені операції.');
  if(!Number.isSafeInteger(Number(x.amountMinor))||Number(x.amountMinor)>=0)throw new TypeError('Очікується від’ємна сума витрати у банківських мінімальних одиницях.');
  const exponent=Number(x.currencyExponent);
  if(!Number.isInteger(exponent)||exponent<0||exponent>4)throw new TypeError('Некоректна точність валюти у виписці.');
  const amount=Math.abs(Number(x.amountMinor))/Math.pow(10,exponent);
  if(!Number.isFinite(amount)||amount<=0)throw new TypeError('Некоректна сума витрати.');
  const scaled=amount*100,ledgerMinor=Math.round(scaled);
  if(!Number.isSafeInteger(ledgerMinor)||Math.abs(scaled-ledgerMinor)>1e-7)throw new RangeError('Ця операція має точність понад 2 знаки після коми. Поточний облік OSETR не може безпечно зберегти її без втрати точності.');
  if(!category||category.length>60)throw new TypeError('Потрібна коректна категорія витрат.');
  const date=new Date(x.bookingDate||x.valueDate);
  if(!Number.isFinite(date.getTime()))throw new TypeError('Некоректна дата банківської операції.');
  return {...x,id:x.id,n:amount,kind:'expense',k:'expense',c:category,sc:'',accountId:account.id,currency,amountMinor:ledgerMinor,
   bankAmountMinor:Number(x.amountMinor),bankCurrencyExponent:exponent,date:date.toISOString(),note:String(x.description||'').trim(),source:'bank-import',
   linkedAccountId:account.id,categoryId:category,userReviewed:x.userReviewed===true,reviewedAt:x.reviewedAt||null};
 }
 root.OSETRBankLedgerAdapter=Object.freeze({toLedgerOperation});
 if(typeof module!=='undefined'&&module.exports)module.exports=root.OSETRBankLedgerAdapter;
})(typeof globalThis!=='undefined'?globalThis:this);
