/* OSETR — authenticated Monobank read-only integration.
 * Bank API tokens are sent once over HTTPS and never written to browser storage.
 */
let createClient;
try {
  ({createClient}=await import("https://esm.sh/@supabase/supabase-js@2.58.0"));
} catch (firstError) {
  try {
    ({createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/+esm"));
  } catch (secondError) {
    const fail=event=>{event?.preventDefault();const el=document.getElementById("monoStatus");if(el){el.textContent=navigator.onLine?"Не завантажився модуль авторизації. Онови OSETR через Safari та повтори.":"Для першого входу потрібен інтернет.";el.classList.add("red");}};
    const install=()=>{document.getElementById("monoAuthForm")?.addEventListener("submit",fail);document.getElementById("monoConnectForm")?.addEventListener("submit",fail);fail();};
    if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install,{once:true});else install();
    // Keep the finance shell operational when both authorization CDNs are unavailable.
    // The fallback above reports the failure without leaking an uncaught module error.
  }
}

if (createClient) {
const SUPABASE_URL = "https://xrsgvgyrepdkbdovvecx.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_WBQ2a35Aw_Lc-pe4G0f5UA_w5XgLkn6";
const FUNCTION_URL = SUPABASE_URL + "/functions/v1/monobank-connection";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { headers: { "X-Client-Info": "osetr-pwa-monobank/1.0" } }
});

const $ = id => document.getElementById(id);
const state = { session: null, connection: null, accounts: [], preview: [], truncated: false, busy: false, loadedRange: null, catchupAttemptAt: 0 };
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));
const money = (minor, exponent, currency) =>
  new Intl.NumberFormat("uk-UA", { style:"currency", currency, maximumFractionDigits:Math.min(2, exponent) })
    .format(Number(minor) / Math.pow(10, exponent));
function status(message, error=false) {
  const el=$("monoStatus");
  if(el){el.textContent=message;el.classList.toggle("red",!!error);el.classList.toggle("green",!error)}
}
function busy(value) {
  state.busy=value;
  document.querySelectorAll("[data-mono-action]").forEach(el=>{el.disabled=value||(el.id==="monoImportButton"&&state.truncated)});
}
function show(id, yes=true){const el=$(id);if(el)el.classList.toggle("hidden",!yes)}
function cursorKey(ref){return "osetr-monobank-reviewed-through:"+ref}
function requestKey(ref){return "osetr-monobank-last-request:"+ref}
function markReviewedThrough(){
  if(!state.loadedRange)return;
  try{
    const key=cursorKey(state.loadedRange.accountRef),previous=Number(localStorage.getItem(key)||0);
    // Never jump across an unreviewed gap: catch-up relies on a contiguous cursor.
    // A first reviewed range establishes the initial baseline.
    const {from,to}=state.loadedRange;
    if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<=0||to<from)return;
    if(!Number.isSafeInteger(previous)||previous<=0||(from<=previous+1&&to>previous)){
      localStorage.setItem(key,String(to));
    }
  }catch{}
}
function localDateInput(seconds){
  const d=new Date(seconds*1000),local=new Date(d.getTime()-d.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,10);
}
async function catchUpMissed(){
  if(!navigator.onLine||state.busy||!state.session?.user||!state.connection?.connected)return;
  const ext=state.accounts[Number($("monoExternalAccount")?.value||0)];
  if(!ext)return;
  let last=0,lastRequest=0;
  try{last=Number(localStorage.getItem(cursorKey(ext.ref))||0);lastRequest=Number(localStorage.getItem(requestKey(ext.ref))||0)}catch{}
  const now=Math.floor(Date.now()/1000);
  if(!Number.isSafeInteger(last)||last<=0||now-last<=60)return;
  if(Date.now()-lastRequest<65000){status("Є пропущений період. Monobank дозволяє запит виписки раз на 60 секунд — повторна перевірка буде доступна трохи пізніше.");return}
  const from=Math.max(1,last-7*86400),to=Math.min(now,from+31*86400+3600);
  if(to<=from)return;
  $("monoFrom").value=localDateInput(from);
  $("monoTo").value=localDateInput(to);
  state.catchupAttemptAt=Date.now();
  status("Інтернет відновився. Завантажую пропущені операції з "+new Date(from*1000).toLocaleDateString("uk-UA")+" — перевір їх перед імпортом.");
  await loadStatement({from,to});
}
function renderAuth() {
  const signed=!!state.session?.user;
  show("monoAuthForm",!signed);
  show("monoSignedIn",signed);
  show("monoBankTools",signed);
  const who=$("monoSignedEmail");
  if(who)who.textContent=state.session?.user?.email||"Авторизовано";
  const headline=$("monoConnectHeadline");
  if(headline)headline.textContent=state.connection?.connected
    ?"Monobank підключено — можна завантажити виписку"
    :signed?"Крок 2 із 2 — додай токен Monobank":"Крок 1 із 2 — увійди в OSETR";
  const dot=document.querySelector(".bank-connect-status");
  if(dot){
    const connected=!!state.connection?.connected;
    dot.querySelector("strong").textContent=connected
      ? "Monobank підключено · "+(state.connection.accountCount||0)+" рах."
      : signed ? "Авторизовано · банк ще не підключено" : "Потрібен вхід до OSETR";
    dot.classList.toggle("is-connected",connected);
  }
  const monoRow=$("monoProviderStatus");
  if(monoRow)monoRow.textContent=state.connection?.connected?"Підключено":"Не підключено";
  const assets=$("assetsBanksValue");
  if(assets)assets.textContent=state.connection?.connected?"Monobank підключено":"Налаштувати Open Banking";
}
async function callFunction(action, payload={}) {
  const {data:{session},error}=await supabase.auth.getSession();
  if(error)throw error;
  if(!session?.access_token)throw new Error("Спочатку увійди до OSETR.");
  const response=await fetch(FUNCTION_URL,{
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "Authorization":"Bearer "+session.access_token,
      "apikey":SUPABASE_PUBLISHABLE_KEY
    },
    body:JSON.stringify({action,...payload}),
    cache:"no-store",
    credentials:"omit"
  });
  let result={};
  try{result=await response.json()}catch{}
  if(!response.ok)throw new Error(result.error||"Помилка захищеного банківського сервісу ("+response.status+").");
  return result;
}
async function refreshStatus() {
  if(!state.session){state.connection=null;state.accounts=[];state.preview=[];state.truncated=false;renderAuth();renderBankAccounts();renderPreview();return}
  try{
    state.connection=await callFunction("status");
    state.accounts=Array.isArray(state.connection.accounts)?state.connection.accounts:[];
    renderAuth();
    renderBankAccounts();
    const diagnostics=state.connection.diagnostics||{};
    if(diagnostics.encryptionKey==="missing"){
      status("Підключення OSETR і база доступні, але серверний ключ шифрування Monobank не налаштований. Токен поки не вводь.",true);
    }else if(state.connection.connected){
      status("Monobank підключено. Авторизація, база та серверне шифрування перевірені.");
    }else{
      status("Сервер OSETR готовий: авторизація, база та шифрування доступні. Можна підключати Monobank.");
    }
  }catch(error){status(error.message,true)}
}
function renderBankAccounts() {
  const select=$("monoExternalAccount");
  if(!select)return;
  select.innerHTML=state.accounts.map((a,i)=>{
    const currency=currencyName(Number(a.currencyCode));
    const pan=Array.isArray(a.maskedPan)?a.maskedPan.join(" · "):"";
    return '<option value="'+i+'">'+esc(currency)+" · "+esc(a.type||"Рахунок")+(pan?" · "+esc(pan):"")+"</option>";
  }).join("");
  updateTargetAccounts();
}
function currencyName(code){return ({980:"UAH",840:"USD",978:"EUR",985:"PLN",826:"GBP",392:"JPY",414:"KWD"})[code]||"Невідома валюта"}
function updateTargetAccounts(){
  const ext=state.accounts[Number($("monoExternalAccount")?.value||0)];
  const currency=ext?currencyName(Number(ext.currencyCode)):"";
  const targets=(window.OSETRMonobankBridge?.getAccounts?.()||[]).filter(a=>(a.currency||"UAH").toUpperCase()===currency);
  const select=$("monoTargetAccount");
  if(!select)return;
  select.innerHTML=targets.length
    ?targets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+" · "+esc(currency)+"</option>").join("")
    :'<option value="">Немає рахунку OSETR у валюті '+esc(currency||"—")+"</option>";
  $("monoTargetHint").textContent=Number(ext?.currencyCode)===414
    ?"KWD має 3 знаки після коми, а поточний облік OSETR підтримує 2. Імпорт цієї валюти вимкнено, щоб не округлювати суми."
    :targets.length
      ?"Покупки, комісії та перекази іншим людям спишуться з цього рахунку; власні перекази — на окремо вибраний рахунок-одержувач."
      :"Створи рахунок OSETR у валюті "+(currency||"банківського рахунку")+" у розділі «Гроші» перед імпортом.";
}
function renderPreview() {
  const host=$("monoStatementPreview");
  if(!host)return;
  if(!state.preview.length){host.innerHTML='<div class="empty">Отримай виписку, щоб переглянути операції.</div>';show("monoImportControls",false);return}
  const cats=window.OSETRMonobankBridge?.getCategories?.()||{income:[],expense:[]};
  const sourceAccountId=$("monoTargetAccount")?.value||"";
  const sourceCurrency=state.accounts[Number($("monoExternalAccount")?.value||0)]?currencyName(Number(state.accounts[Number($("monoExternalAccount")?.value||0)].currencyCode)):"";
  const targets=(window.OSETRMonobankBridge?.getAccounts?.()||[]).filter(a=>a.currency===sourceCurrency&&String(a.id)!==String(sourceAccountId));
  host.innerHTML=state.preview.map((tx,index)=>{
    const incoming=tx.amountMinor>0;
    const canReview=!incoming&&tx.amountMinor<0&&tx.status==="booked"&&tx.currencyExponent<=2;
    const opts=(cats.expense||[]).map(c=>'<option value="'+esc(c)+'">'+esc(c)+"</option>").join("");
    const targetOpts=targets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join("");
    return '<div class="mono-transaction">'+
      '<div class="mono-transaction-main"><span><strong>'+esc(new Date(tx.bookingDate).toLocaleString("uk-UA"))+'</strong><small>'+esc(tx.description)+(tx.counterpartyName?" · "+esc(tx.counterpartyName):"")+'</small></span>'+
      '<b class="'+(incoming?"green":"red")+'">'+(incoming?"+":"−")+esc(money(Math.abs(tx.amountMinor),tx.currencyExponent,tx.currency))+'</b></div>'+
      '<div class="mono-transaction-controls"><span class="pill">'+(tx.status==="pending"?"Очікує проведення":"Проведено")+'</span>'+
      (canReview?'<label>Що це за операція?<select data-mono-kind="'+index+'"><option value="">Оберіть тип — обов’язково</option><option value="purchase">Покупка · витрата</option><option value="fee">Банківська комісія</option><option value="own_transfer">Переказ між моїми рахунками</option><option value="external_transfer">Переказ іншій людині / на інший банк</option><option value="ignore">Не імпортувати · повернення / інше</option></select></label>'+
       '<label class="hidden" data-mono-category-wrap="'+index+'">Категорія витрати<select data-mono-category="'+index+'"><option value="">Оберіть категорію</option>'+opts+'</select></label>'+
       '<label class="hidden" data-mono-target-wrap="'+index+'">Куди переказано<select data-mono-target="'+index+'"><option value="">Оберіть рахунок OSETR</option>'+targetOpts+'</select></label>'+
       '<small class="hint">Невизначені перекази не позначай як покупки. Переказ між власними рахунками змінить обидва залишки, але не витрати.</small>'
       :'<small class="hint">'+(incoming?"Надходження — поки не імпортується":tx.status!=="booked"?"Очікує проведення — не імпортується":"Понад 2 знаки після коми — поточний облік не підтримує")+"</small>")+
      "</div></div>";
  }).join('') + (state.truncated ? '<p class="hint red">Monobank повернув максимум 500 операцій за цей запит. Імпорт вимкнено, щоб не пропустити частину виписки. Звузь період і завантаж виписку знову.</p>' : "");
  show("monoImportControls",true);
  $("monoPreviewSummary").textContent="Отримано: "+state.preview.length+" · проведені списання: "+state.preview.filter(x=>x.amountMinor<0&&x.status==="booked").length+" · надходження пропущено: "+state.preview.filter(x=>x.amountMinor>0).length+" · очікує: "+state.preview.filter(x=>x.status!=="booked").length;
}
async function sendMagicLink(event){
  event.preventDefault();if(state.busy)return;
  const email=$("monoEmail").value.trim();
  if(!email){status("Вкажи електронну пошту.",true);return}
  busy(true);
  try{
    const {error}=await supabase.auth.signInWithOtp({
      email,
      options:{emailRedirectTo:window.location.origin+window.location.pathname}
    });
    if(error)throw error;
    status("Посилання для входу надіслано. Відкрий лист на цьому пристрої та перейди за посиланням.");
  }catch(error){status(error.message||"Не вдалося надіслати лист.",true)}
  finally{busy(false)}
}
async function checkAuthSession(){
  if(state.busy)return;
  busy(true);
  try{
    const {data,error}=await supabase.auth.getSession();
    if(error)throw error;
    state.session=data.session;
    renderAuth();
    if(state.session){
      await refreshStatus();
      status(state.connection?.connected
        ?"Вхід підтверджено. Monobank уже підключений."
        :"Вхід підтверджено. Тепер встав персональний API-токен Monobank у кроці 2.");
    }else{
      status("Вхід ще не підтверджено. Відкрий найновіший лист OSETR на цьому пристрої й у тому самому браузері. Якщо посилання вже використане або прострочене — надішли нове.",true);
    }
  }catch(error){status("Не вдалося перевірити вхід: "+(error.message||"невідома помилка"),true)}
  finally{busy(false)}
}
async function connectBank(event){
  event.preventDefault();if(state.busy)return;
  const input=$("monoApiToken"),token=input?.value.trim()||"";
  if(token.length<20){status("Встав чинний персональний API-токен Monobank.",true);return}
  busy(true);status("Перевіряємо токен у Monobank та зберігаємо його зашифрованим…");
  try{
    const result=await callFunction("connect",{token});
    state.connection=result;
    state.accounts=Array.isArray(result.accounts)?result.accounts:[];
    if(input)input.value="";
    renderAuth();renderBankAccounts();
    status("Monobank підключено. Токен зашифровано на сервері; у браузері він не зберігається.");
  }catch(error){if(input)input.value="";status(error.message||"Не вдалося підключити Monobank.",true)}
  finally{busy(false)}
}
async function disconnectBank(){
  if(state.busy||!confirm("Від’єднати Monobank? Зашифрований токен буде видалено з сервера. Уже імпортовані операції OSETR залишаться."))return;
  busy(true);
  try{await callFunction("disconnect");state.connection={connected:false};state.accounts=[];state.preview=[];state.truncated=false;renderAuth();renderBankAccounts();renderPreview();status("Monobank від’єднано. Історію OSETR не змінено.")}
  catch(error){status(error.message,true)}
  finally{busy(false)}
}
async function loadStatement(range=null){
  if(state.busy)return;
  const ext=state.accounts[Number($("monoExternalAccount")?.value||0)];
  if(!ext){status("Спочатку підключи Monobank.",true);return}
  const fromValue=$("monoFrom").value,toValue=$("monoTo").value;
  if(!range&&(!fromValue||!toValue)){status("Вкажи початок і кінець періоду.",true);return}
  const from=range?Number(range.from):Math.floor(new Date(fromValue+"T00:00:00").getTime()/1000);
  const to=range?Number(range.to):Math.floor(new Date(toValue+"T23:59:59").getTime()/1000);
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||to-from>31*86400+3600){status("Період має бути коректним і не перевищувати 31 день + 1 годину.",true);return}
  busy(true);status("Завантажуємо виписку лише для читання…");state.preview=[];state.truncated=false;state.loadedRange=null;renderPreview();
  try{
    try{localStorage.setItem(requestKey(ext.ref),String(Date.now()))}catch{}
    const result=await callFunction("sync",{accountRef:ext.ref,from,to});
    state.preview=Array.isArray(result.transactions)?result.transactions:[];
    state.truncated=result.truncated===true;
    state.loadedRange={accountRef:ext.ref,from,to};
    renderPreview();
    if(!state.preview.length&&!state.truncated){
      markReviewedThrough();
      if(Math.floor(Date.now()/1000)-to>60)setTimeout(()=>catchUpMissed(),65000);
    }
    status(state.truncated?"Завантажено 500 операцій із довшої виписки. Звузь період — імпорт часткового результату заблоковано.":"Виписку завантажено. Переглянь кожне списання й класифікуй його; жодну операцію ще не додано.");
  }catch(error){status(error.message||"Не вдалося отримати виписку.",true)}
  finally{busy(false)}
}

async function importSelected(){
  if(state.busy||!state.preview.length)return;
  if(state.truncated){status("Звузь період виписки: частковий імпорт заблоковано, щоб не втратити операції.",true);return}
  const sourceId=$("monoTargetAccount")?.value;
  const account=(window.OSETRMonobankBridge?.getAccounts?.()||[]).find(a=>String(a.id)===String(sourceId));
  if(!account){status("Немає рахунку OSETR відповідної валюти.",true);return}
  const selected=[];
  for(let i=0;i<state.preview.length;i++){
    const tx=state.preview[i];
    if(!(tx.amountMinor<0&&tx.status==="booked"&&tx.currencyExponent<=2))continue;
    const reviewType=document.querySelector('[data-mono-kind="'+i+'"]')?.value||"";
    if(!reviewType){status("Для кожної проведеної витрати обери тип операції або «Не імпортувати».",true);return}
    if(reviewType==="ignore")continue;
    if(!["purchase","fee","own_transfer","external_transfer"].includes(reviewType)){status("Невідомий тип банківської операції.",true);return}
    const category=reviewType==="fee"?"Банківські комісії":document.querySelector('[data-mono-category="'+i+'"]')?.value||"";
    const targetAccountId=document.querySelector('[data-mono-target="'+i+'"]')?.value||"";
    if(reviewType==="purchase"&&!category){status("Обери категорію для кожної покупки.",true);return}
    if(reviewType==="own_transfer"&&!targetAccountId){status("Для власного переказу обери рахунок-одержувач OSETR.",true);return}
    if(reviewType==="own_transfer"&&String(targetAccountId)===String(account.id)){status("Рахунок відправника й одержувача мають бути різними.",true);return}
    selected.push({...tx,reviewType,category,targetAccountId});
  }
  if(!selected.length){
    if(!confirm("Усі списання позначено як «Не імпортувати». Зафіксувати перевірку цього періоду, щоб OSETR не запитував його повторно?"))return;
    markReviewedThrough();
    status("Період перевірено. Жодної операції не додано.");
    if(state.loadedRange&&Math.floor(Date.now()/1000)-state.loadedRange.to>60)setTimeout(()=>catchUpMissed(),65000);
    return;
  }
  if(!confirm("Створити резервну копію та додати "+selected.length+" перевірених операцій? Власні перекази змінять залишки двох рахунків, але не витрати. Дублікати буде пропущено."))return;
  busy(true);
  try{
    const result=await window.OSETRMonobankBridge.importRows(selected,account,state.connection?.connectionId);
    markReviewedThrough();
    status(result.added ? "Імпорт завершено: додано "+result.added+", дублікатів пропущено "+result.duplicates+". Резервну копію створено." : "Нових операцій немає: усі вибрані записи вже імпортовано раніше.");
    if(state.loadedRange&&Math.floor(Date.now()/1000)-state.loadedRange.to>60)setTimeout(()=>catchUpMissed(),65000);
  }catch(error){status("Імпорт скасовано: "+(error.message||"невідома помилка"),true)}
  finally{busy(false)}
}
async function signOut(){
  if(state.busy)return;
  busy(true);
  try{const {error}=await supabase.auth.signOut();if(error)throw error;state.session=null;state.connection=null;state.accounts=[];state.preview=[];renderAuth();renderBankAccounts();renderPreview();status("Вийшов з облікового запису OSETR.")}
  catch(error){status(error.message,true)}
  finally{busy(false)}
}
function bind(){
  if(window.__osetrMonoBound)return;
  window.__osetrMonoBound=true;
  $("monoAuthForm")?.addEventListener("submit",sendMagicLink);
  $("monoConnectForm")?.addEventListener("submit",connectBank);
  $("monoLoadStatement")?.addEventListener("click",loadStatement);
  $("monoImportButton")?.addEventListener("click",importSelected);
  $("monoDisconnect")?.addEventListener("click",disconnectBank);
  $("monoSignOut")?.addEventListener("click",signOut);
  $("monoCheckSession")?.addEventListener("click",checkAuthSession);
  $("monoExternalAccount")?.addEventListener("change",()=>{state.preview=[];state.loadedRange=null;state.truncated=false;updateTargetAccounts();renderPreview()});
  $("monoTargetAccount")?.addEventListener("change",renderPreview);
  $("monoStatementPreview")?.addEventListener("change",event=>{
    const kind=event.target.closest("[data-mono-kind]");
    if(kind){
      const i=kind.getAttribute("data-mono-kind");
      const category=$('[data-mono-category-wrap="'+i+'"]'),target=$('[data-mono-target-wrap="'+i+'"]');
      if(category)category.classList.toggle("hidden",kind.value!=="purchase");
      if(target)target.classList.toggle("hidden",kind.value!=="own_transfer");
    }
  });
  const now=new Date(),to=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const fromDate=new Date(now);fromDate.setDate(fromDate.getDate()-6);
  const from=new Date(fromDate.getTime()-fromDate.getTimezoneOffset()*60000).toISOString().slice(0,10);
  if($("monoFrom"))$("monoFrom").value=from;
  if($("monoTo"))$("monoTo").value=to;
  supabase.auth.onAuthStateChange((event,session)=>{
    state.session=session;
    renderAuth();
    if(session)setTimeout(async()=>{
      await refreshStatus();
      if(event==="SIGNED_IN")status("Вхід до OSETR підтверджено. Тепер можна підключити Monobank.");
      await catchUpMissed();
    },0);
    else{state.connection=null;state.accounts=[];state.preview=[];state.truncated=false;renderBankAccounts();renderPreview()}
  });
  supabase.auth.getSession().then(async ({data,error})=>{
    if(error)throw error;
    state.session=data.session;renderAuth();
    if(state.session){await refreshStatus();await catchUpMissed()}
  }).catch(error=>status(error.message,true));
  window.addEventListener("online",()=>{if(Date.now()-state.catchupAttemptAt>65000)setTimeout(()=>catchUpMissed(),1000)});
  renderAuth();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();

}
