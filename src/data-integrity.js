/* ONYX Finance — read-only local data integrity diagnostics. */
(function(root){
 'use strict';
 const validDate=v=>{
  if(v==null||v==='')return false;
  if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)){
   const [year,month,day]=v.split('-').map(Number);
   const date=new Date(Date.UTC(year,month-1,day));
   return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
  }
  const date=new Date(v);
  return Number.isFinite(date.getTime());
 };
 const amount=v=>v!==null&&v!==undefined&&typeof v!=='boolean'&&!(typeof v==='string'&&!v.trim())&&Number.isFinite(Number(v));
 function auditData(data){
  const issues=[];
  const guidance={
   'invalid-data':'Перевір резервну копію та переконайся, що файл даних не пошкоджений.',
   'invalid-collection':'Перевір структуру цього розділу в резервній копії; не перезаписуй дані до створення копії.',
   'invalid-crypto-date':'Перевір дату криптооперації та її порядок в історії.',
   'invalid-account':'Відкрий рахунки й перевір запис; не видаляй його, доки не з’ясуєш, чи є пов’язані операції.',
   'missing-account-id':'Перевір рахунок і його ідентифікатор у даних резервної копії.',
   'duplicate-account-id':'Знайди обидва рахунки з цим ID. Перевір пов’язані операції перед будь-яким виправленням.',
   'invalid-opening-balance':'Звір початковий залишок із випискою банку або фактичним залишком.',
   'invalid-account-currency':'Перевір код валюти рахунку (наприклад, UAH, USD або EUR).',
   'invalid-operation':'Перевір запис операції в історії та його поля.',
   'duplicate-operation-id':'Знайди обидві операції та звір дату, суму й опис. Не видаляй автоматично.',
   'invalid-operation-date':'Відкрий операцію та вкажи правильну дату.',
   'invalid-transfer-accounts':'Перевір рахунок списання й рахунок зарахування переказу.',
   'missing-transfer-source':'Перевір, чи існує рахунок списання або чи не був він перейменований/видалений.',
   'missing-transfer-destination':'Перевір, чи існує рахунок зарахування або чи не був він перейменований/видалений.',
   'invalid-transfer-amount':'Звір суми списання й зарахування з фактичним переказом.',
   'same-currency-transfer-mismatch':'Якщо валюта однакова, звір обидві суми переказу з квитанцією.',
   'invalid-operation-kind':'Перевір, чи операція є доходом або витратою.',
   'invalid-operation-amount':'Вкажи додатну суму та звір її з джерелом.',
   'missing-operation-category':'Вибери відповідну категорію операції.',
   'missing-operation-account':'Вибери рахунок або перевір, чи не був пов’язаний рахунок видалений.',
   'invalid-operation-currency':'Перевір трилітерний код валюти операції.',
   'invalid-asset':'Перевір запис активу в розділі активів.',
   'duplicate-asset-id':'Знайди активи з однаковим ID та перевір їхні пов’язані інвестиційні події перед виправленням.',
   'missing-asset-account':'Перевір прив’язку активу до рахунку; рахунок міг бути видалений або змінити ID.',
   'missing-asset-name':'Додай зрозумілу назву активу.',
   'invalid-asset-value':'Звір вартість активу; значення має бути числом не менше нуля.',
   'invalid-asset-currency':'Перевір код валюти активу.',
   'invalid-debt':'Перевір картку боргу та її поля.',
   'duplicate-debt-id':'Знайди картки з однаковим ID і звір історію погашень.',
   'invalid-debt-direction':'Визнач, чи це борг, який тобі винні, чи борг, який винен ти.',
   'invalid-debt-amount':'Звір початкову суму боргу з домовленістю.',
   'invalid-debt-currency':'Перевір валюту боргу.',
   'invalid-debt-date':'Перевір дату створення боргу.',
   'invalid-debt-payment':'Звір суму платежу з фактичним погашенням.',
   'invalid-debt-payment-date':'Перевір дату платежу.',
   'debt-overpaid':'Звір усі платежі: їхня сума не повинна перевищувати початковий борг.',
   'invalid-crypto-ledger':'Перевір послідовність купівель, продажів і переказів у криптоісторії.',
   'crypto-check-unavailable':'Онови застосунок і повтори перевірку; це повідомлення не означає помилку у твоїх даних.'
  };
  const add=(severity,code,message,entity,index)=>issues.push({severity,code,message,entity,index,recommendation:guidance[code]||'Перевір відповідний запис у застосунку та звір його з першоджерелом.'});
  if(!data||typeof data!=='object'){return {checkedAt:new Date().toISOString(),summary:{errors:1,warnings:0,info:0},issues:[{severity:'error',code:'invalid-data',message:'Дані застосунку не є коректним об’єктом.'}]};}
  for(const field of ['accounts','ops','assets','reconciliations','investmentTransactions','debts','cryptoTransactions']){
   if(Object.prototype.hasOwnProperty.call(data,field)&&data[field]!=null&&!Array.isArray(data[field]))add('error','invalid-collection','Поле '+field+' має бути масивом записів.',field,null);
  }
  if(data.settings!=null&&(typeof data.settings!=='object'||Array.isArray(data.settings)))add('error','invalid-collection','Налаштування мають бути об’єктом.','settings',null);
  if(data.settings&&data.settings.financialGoals!=null&&!Array.isArray(data.settings.financialGoals))add('error','invalid-collection','Фінансові цілі мають бути масивом записів.','goal',null);
  const accounts=Array.isArray(data.accounts)?data.accounts:[];
  const ops=Array.isArray(data.ops)?data.ops:[];
  const assets=Array.isArray(data.assets)?data.assets:[];
  const accountIds=new Map();
  accounts.forEach((a,i)=>{
   if(!a||typeof a!=='object'){add('error','invalid-account','Запис рахунку має некоректний формат.','account',i);return;}
   const id=String(a.id??'');
   if(!id)add('error','missing-account-id','У рахунку відсутній ідентифікатор.','account',i);
   else if(accountIds.has(id))add('error','duplicate-account-id','Повторюється ідентифікатор рахунку: '+id+'.','account',i);
   else accountIds.set(id,i);
   const opening=a.openingBalanceMinor!=null?a.openingBalanceMinor:a.opening;
   if(opening!=null&&!amount(opening))add('error','invalid-opening-balance','Некоректний початковий залишок рахунку.','account',i);
   if(a.currency&&!/^[A-Z]{3}$/.test(String(a.currency)))add('warning','invalid-account-currency','Нестандартний код валюти рахунку: '+String(a.currency)+'.','account',i);
  });
  const seenOps=new Map();
  ops.forEach((o,i)=>{
   if(!o||typeof o!=='object'){add('error','invalid-operation','Операція має некоректний формат.','operation',i);return;}
   const id=String(o.id??'');
   if(id&&seenOps.has(id))add('warning','duplicate-operation-id','Повторюється ідентифікатор операції: '+id+'. Перевір, чи це дубль.','operation',i);
   else if(id)seenOps.set(id,i);
   if(!validDate(o.date))add('warning','invalid-operation-date','В операції відсутня або некоректна дата.','operation',i);
   if(o.type==='transfer'){
    const from=String(o.from??''),to=String(o.to??'');
    if(!from||!to||from===to)add('error','invalid-transfer-accounts','Переказ має містити два різні рахунки.','operation',i);
    if(from&&!accountIds.has(from))add('warning','missing-transfer-source','Рахунок списання переказу не знайдений: '+from+'.','operation',i);
    if(to&&!accountIds.has(to))add('warning','missing-transfer-destination','Рахунок зарахування переказу не знайдений: '+to+'.','operation',i);
    const a=Number(o.sourceAmount??o.amount??o.n),b=Number(o.destinationAmount??o.amount??o.n);
    if(!Number.isFinite(a)||a<=0||!Number.isFinite(b)||b<=0)add('error','invalid-transfer-amount','Сума переказу має бути додатною та коректною.','operation',i);
    const sc=o.sourceCurrency||o.currency,dc=o.destinationCurrency||o.currency;
    if(sc&&dc&&sc===dc&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)>0.005)add('warning','same-currency-transfer-mismatch','Переказ в одній валюті має різні суми списання та зарахування.','operation',i);
   }else{
    const kind=o.kind||o.k;
    if(!['income','expense'].includes(kind))add('error','invalid-operation-kind','Невідомий тип операції: '+String(kind)+'.','operation',i);
    if(!amount(o.n)||Number(o.n)<=0)add('error','invalid-operation-amount','Сума доходу або витрати має бути більшою за нуль.','operation',i);
    if(!String(o.c??'').trim())add('warning','missing-operation-category','В операції не вказана категорія.','operation',i);
    const accountId=String(o.accountId??'');
    if(!accountId||!accountIds.has(accountId))add('warning','missing-operation-account','Рахунок операції не знайдений або не вказаний.','operation',i);
   }
   const currency=o.currency;
   if(currency&&!/^[A-Z]{3}$/.test(String(currency)))add('warning','invalid-operation-currency','Некоректний код валюти операції.','operation',i);
  });
  const assetIds=new Map();
  assets.forEach((a,i)=>{
   if(!a||typeof a!=='object'){add('error','invalid-asset','Актив має некоректний формат.','asset',i);return;}
   const id=String(a.id??'');
   if(id&&assetIds.has(id))add('warning','duplicate-asset-id','Повторюється ідентифікатор активу: '+id+'. Перевір пов’язані інвестиційні події.','asset',i);
   else if(id)assetIds.set(id,i);
   if(!String(a.name??'').trim())add('warning','missing-asset-name','В активу немає назви.','asset',i);
   if(!amount(a.value)||Number(a.value)<0)add('error','invalid-asset-value','Вартість активу має бути невід’ємною числовою сумою.','asset',i);
   if(a.currency&&!/^[A-Z]{3}$/.test(String(a.currency)))add('warning','invalid-asset-currency','Некоректний код валюти активу.','asset',i);
   if(a.linkedAccountId&&!accountIds.has(String(a.linkedAccountId)))add('warning','missing-asset-account','Актив прив’язаний до відсутнього рахунку: '+String(a.linkedAccountId)+'.','asset',i);
  });
  const investmentTypes=['etf','stock','bond','real_estate','taxi','business','deposit','equipment','other'];
  assets.forEach((a,i)=>{
   if(!a||typeof a!=='object')return;
   for(const field of ['invested','income','costs'])if(a[field]!=null&&(!amount(a[field])||Number(a[field])<0))add('error','invalid-investment-amount','Некоректне поле '+field+' в інвестиції.','asset',i);
   if(a.assetType&&!investmentTypes.includes(a.assetType))add('warning','invalid-investment-type','Невідомий тип інвестиції.','asset',i);
   if(a.url){try{const u=new URL(a.url);if(!['http:','https:'].includes(u.protocol))throw new Error('scheme')}catch(e){add('warning','invalid-investment-url','Посилання активу має бути http або https.','asset',i)}}
  });
  const reconciliations=Array.isArray(data.reconciliations)?data.reconciliations:[];
  reconciliations.forEach((r,i)=>{
   if(!r||typeof r!=='object'){add('error','invalid-reconciliation','Запис звірки має некоректний формат.','reconciliation',i);return;}
   const accountId=String(r.accountId||'');
   if(!accountId)add('error','invalid-reconciliation-account','У звірці не вказаний рахунок.','reconciliation',i);
   else if(!accountIds.has(accountId))add('warning','missing-reconciliation-account','Звірка посилається на відсутній рахунок: '+accountId+'.','reconciliation',i);
   if(!validDate(r.date))add('warning','invalid-reconciliation-date','У звірці відсутня або некоректна дата.','reconciliation',i);
   if(!amount(r.expected)||!amount(r.actual)||!amount(r.difference))add('error','invalid-reconciliation-amount','Суми звірки мають бути числами.','reconciliation',i);
   if(validDate(r.date)&&amount(r.expected)&&amount(r.actual)&&Math.abs(Number(r.difference)-(Number(r.actual)-Number(r.expected)))>0.005)add('warning','reconciliation-difference-mismatch','Розбіжність не відповідає фактичному й розрахунковому залишку.','reconciliation',i);
  });
  const investmentTransactions=Array.isArray(data.investmentTransactions)?data.investmentTransactions:[];
  const investmentIds=new Set(assets.filter(a=>a&&a.id!=null).map(a=>String(a.id)));
  investmentTransactions.forEach((t,i)=>{
   if(!t||typeof t!=='object'){add('error','invalid-investment-transaction','Подія інвестиції має некоректний формат.','investment',i);return;}
   if(!investmentIds.has(String(t.assetId||'')))add('warning','orphan-investment-transaction','Подія посилається на відсутню інвестицію.','investment',i);
   if(t.accountId&&!accountIds.has(String(t.accountId)))add('warning','missing-investment-account','Рахунок грошового руху інвестиції не знайдений.','investment',i);
   if(!['contribution','purchase','income','expense','valuation','sale'].includes(t.type))add('error','invalid-investment-transaction-type','Невідомий тип події інвестиції.','investment',i);
   if(!amount(t.amount)||Number(t.amount)<0||(t.type!=='valuation'&&Number(t.amount)<=0))add('error','invalid-investment-transaction-amount','Некоректна сума події інвестиції.','investment',i);
   if(!validDate(t.date))add('warning','invalid-investment-transaction-date','У події інвестиції відсутня або некоректна дата.','investment',i);
   if(t.units!=null&&(!amount(t.units)||Number(t.units)<=0))add('warning','invalid-investment-transaction-units','Некоректна кількість часток в інвестиційній події.','investment',i);
  });
  const debts=Array.isArray(data.debts)?data.debts:[];
  const debtIds=new Set();
  debts.forEach((d,i)=>{
   if(!d||typeof d!=='object'){add('error','invalid-debt','Запис боргу має некоректний формат.','debt',i);return;}
   const id=String(d.id??'');
   if(id&&debtIds.has(id))add('warning','duplicate-debt-id','Повторюється ідентифікатор боргу: '+id+'.','debt',i);
   if(id)debtIds.add(id);
   if(!['receivable','payable'].includes(d.direction))add('error','invalid-debt-direction','Невідомий напрямок боргу.','debt',i);
   if(!amount(d.amount)||Number(d.amount)<=0)add('error','invalid-debt-amount','Сума боргу має бути більшою за нуль.','debt',i);
   if(!/^[A-Z]{3}$/.test(String(d.currency||'UAH')))add('warning','invalid-debt-currency','Некоректний код валюти боргу.','debt',i);
   if(!validDate(d.date))add('warning','invalid-debt-date','У боргу відсутня або некоректна дата.','debt',i);
   const payments=Array.isArray(d.payments)?d.payments:[];
   let paid=0;
   payments.forEach((p,j)=>{
    if(!p||!amount(p.amount)||Number(p.amount)<=0){add('error','invalid-debt-payment','Некоректна сума погашення боргу.','debt',i);return;}
    if(!validDate(p.date))add('warning','invalid-debt-payment-date','У погашенні боргу відсутня або некоректна дата.','debt',i);
    paid+=Number(p.amount);
   });
   if(amount(d.amount)&&paid>Number(d.amount)+0.005)add('error','debt-overpaid','Сума зафіксованих погашень перевищує початковий борг.','debt',i);
  });
  const financialGoals=Array.isArray(data.settings&&data.settings.financialGoals)?data.settings.financialGoals:[];
  const goalIds=new Set(),goalAccounts=new Set();
  financialGoals.forEach((g,i)=>{
   if(!g||typeof g!=='object'){add('error','invalid-financial-goal','Фінансова ціль має некоректний формат.','goal',i);return;}
   const id=String(g.id??'');
   if(!id)add('error','missing-financial-goal-id','У фінансової цілі відсутній ідентифікатор.','goal',i);
   else if(goalIds.has(id))add('warning','duplicate-financial-goal-id','Повторюється ідентифікатор фінансової цілі: '+id+'.','goal',i);
   else goalIds.add(id);
   if(!String(g.name??'').trim()||String(g.name).length>80)add('error','invalid-financial-goal-name','Назва фінансової цілі має бути від 1 до 80 символів.','goal',i);
   if(!amount(g.target)||Number(g.target)<=0)add('error','invalid-financial-goal-target','Цільова сума має бути числом більшим за нуль.','goal',i);
   if(!/^[A-Z]{3}$/.test(String(g.currency||'UAH')))add('warning','invalid-financial-goal-currency','Перевір валюту фінансової цілі.','goal',i);
   if(g.initial!=null&&(!amount(g.initial)||Number(g.initial)<0))add('error','invalid-financial-goal-initial','Стартове накопичення цілі не може бути від’ємним або некоректним.','goal',i);
   if(g.date&&!validDate(g.date))add('warning','invalid-financial-goal-date','У фінансової цілі вказана некоректна дата.','goal',i);
   if(g.accountId){
    const account=accounts.find(a=>a&&String(a.id)===String(g.accountId));
    if(!account)add('warning','missing-financial-goal-account','Рахунок, пов’язаний із фінансовою ціллю, не знайдений.','goal',i);
    else if(String(account.currency||'UAH').toUpperCase()!==String(g.currency||'UAH').toUpperCase())add('error','financial-goal-currency-mismatch','Валюта рахунку не збігається з валютою фінансової цілі.','goal',i);
    if(g.status!=='completed'){
     const accountId=String(g.accountId);
     if(goalAccounts.has(accountId))add('warning','duplicate-active-goal-account','Один рахунок пов’язаний із кількома активними цілями; прогрес може рахувати ті самі кошти двічі.','goal',i);
     else goalAccounts.add(accountId);
    }
   }
  });
  const cryptoTransactions=Array.isArray(data.cryptoTransactions)?data.cryptoTransactions:[];
  cryptoTransactions.forEach((trade,i)=>{
   if(trade&&typeof trade==='object'&&trade.date!=null&&!validDate(trade.date))add('warning','invalid-crypto-date','У криптооперації вказана некоректна дата.','crypto',i);
  });
  if(cryptoTransactions.length){
   try{
    const core=root.ONYXFinanceCore;
    if(!core||typeof core.calculateCryptoPortfolio!=='function')add('info','crypto-check-unavailable','Перевірка криптоісторії недоступна в цьому середовищі.','crypto',null);
    else core.calculateCryptoPortfolio(cryptoTransactions,data.cryptoQuotes||{});
   }catch(error){add('error','invalid-crypto-ledger','Криптоісторія має суперечність: '+String(error&&error.message||error)+'.','crypto',null);}
  }
  const summary={errors:issues.filter(x=>x.severity==='error').length,warnings:issues.filter(x=>x.severity==='warning').length,info:issues.filter(x=>x.severity==='info').length};
  return {checkedAt:new Date().toISOString(),summary,issues};
 }
 const api=Object.freeze({auditData});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.ONYXDataIntegrity=api;
})(typeof globalThis!=='undefined'?globalThis:this);
