/* OSETR encrypted cloud backup. Financial data is encrypted in the browser before REST calls. */
import { createClient } from "./supabase-auth-lite.js";
const URL="https://xrsgvgyrepdkbdovvecx.supabase.co";
const KEY="sb_publishable_WBQ2a35Aw_Lc-pe4G0f5UA_w5XgLkn6";
const SESSION="sb-xrsgvgyrepdkbdovvecx-auth-token";
// Never log email, access tokens, refresh tokens, passphrases, or encrypted payloads.
const auth=createClient(URL,KEY);
let cryptoKey=null, salt=null, serverVersion=0, timer=null, busy=false, retryDelay=3000;
const $=id=>document.getElementById(id);
const status=(s,error=false)=>{const el=$("cloudStatus");if(el){el.textContent=s;el.classList.toggle("red",!!error)}};
const b64=b=>{const bytes=new Uint8Array(b);let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function derive(pass,s){const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);return crypto.subtle.deriveKey({name:"PBKDF2",salt:s,iterations:310000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])}
async function encrypt(data){const nonce=random(12),plain=new TextEncoder().encode(JSON.stringify(data)),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},cryptoKey,plain);return {ciphertext:b64(cipher),nonce:b64(nonce)}}
async function decrypt(row){if(row.algorithm!=="AES-256-GCM"||row.kdf!=="PBKDF2-SHA-256")throw new Error("Формат хмарної копії не підтримується цією версією OSETR.");try{const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(row.nonce)},cryptoKey,unb64(row.ciphertext));return JSON.parse(new TextDecoder().decode(plain))}catch(e){if(e instanceof DOMException&&e.name==="OperationError")throw new Error("Фраза шифрування не підходить або хмарна копія пошкоджена.");throw e}}
async function session(){const {data,error}=await auth.auth.getSession();if(error)throw error;if(!data.session)throw new Error("Спочатку увійди за посиланням із email.");return data.session}
async function request(path,options={}){const s=await session();const r=await fetch(URL+"/rest/v1/"+path,{...options,headers:{"apikey":KEY,"Authorization":"Bearer "+s.access_token,"Content-Type":"application/json","Accept":"application/json",...(options.headers||{})},cache:"no-store",credentials:"omit"});const body=await r.text();if(!r.ok)throw new Error("Хмарне сховище: "+r.status+" "+body.slice(0,240));return body?JSON.parse(body):[]}
async function getRemote(){const rows=await request("onyx_encrypted_snapshots?select=user_id,envelope_version,schema_version,key_version,algorithm,kdf,ciphertext,nonce,kdf_salt,client_revision,server_version,updated_at&limit=1");return rows[0]||null}
async function push(data,initial=false){const s=await session(),payload=await encrypt(data),row={user_id:s.user.id,envelope_version:1,schema_version:Number(data.schemaVersion)||1,key_version:1,algorithm:"AES-256-GCM",kdf:"PBKDF2-SHA-256",ciphertext:payload.ciphertext,nonce:payload.nonce,kdf_salt:b64(salt),client_revision:window.ONYXOfflineStore?.getClientId?.()||"web-client",server_version:serverVersion+1,updated_at:new Date().toISOString()};
 let rows;
 if(serverVersion===0){rows=await request("onyx_encrypted_snapshots",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(row)});}
 else{rows=await request("onyx_encrypted_snapshots?user_id=eq."+encodeURIComponent(s.user.id)+"&server_version=eq."+serverVersion,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(row)});}
 if(!rows.length)throw new Error("Хмарна копія змінилася на іншому пристрої. Автоматичне перезаписування зупинено — спочатку віднови актуальну копію.");
 serverVersion=Number(rows[0].server_version);retryDelay=3000;status("Захищену копію оновлено · "+new Date(rows[0].updated_at).toLocaleString("uk-UA"));
}
async function unlockAndSync(restoreOnly=false){
 if(busy)return;busy=true;
 try{
  const pass=$("cloudPassphrase")?.value||"";if(pass.length<12)throw new Error("Фраза шифрування має містити щонайменше 12 символів.");
  const s=await session();let remote=await getRemote();
  if(remote){
   salt=unb64(remote.kdf_salt);cryptoKey=await derive(pass,salt);serverVersion=Number(remote.server_version)||1;
   const remoteData=await decrypt(remote);
   if(restoreOnly){if(!confirm("Замінити поточні дані OSETR зашифрованою копією з хмари? Перед відновленням експортуй локальну копію, якщо вона потрібна."))return;await window.OSETRRestoreCloudData(remoteData);status("Дані відновлено з хмари.");return}
   const local=window.OSETRCurrentData?.(),localSavedAt=Number(localStorage.getItem("fincontrol_v1_saved_at"))||0,remoteSavedAt=Date.parse(remote.updated_at)||0;
   const defaultAccounts=[{id:"cash-default",name:"Готівка",type:"Готівка",opening:0},{id:"card-default",name:"Банківська картка",type:"Банківська картка",opening:0}];
   const accounts=Array.isArray(local?.accounts)?local.accounts:[];
   const accountsChanged=accounts.length!==2||defaultAccounts.some((base,i)=>{const item=accounts[i];return !item||item.id!==base.id||item.name!==base.name||item.type!==base.type||Number(item.opening||0)!==0});
   const hasLocal=!!(local&&((local.ops||[]).length||accountsChanged||(local.assets||[]).length||Object.keys(local.goal||{}).length||(local.cryptoTransactions||[]).length||(local.plannedEvents||[]).length||(local.debts||[]).length||(local.reconciliations||[]).length||(local.investmentTransactions||[]).length||(local.portfolioSnapshots||[]).length));
   if(hasLocal&&(!localSavedAt||localSavedAt>remoteSavedAt)){const reason=!localSavedAt?"На цьому iPhone є дані, але немає часу їх останнього збереження.":"На цьому iPhone є зміни новіші за хмарну копію.";if(!confirm(reason+" Завантажити саме ці дані в хмару? Якщо натиснеш «Скасувати», локальні дані залишаться без змін; для заміни їх копією з хмари використай окрему кнопку відновлення.")){status("Синхронізацію скасовано. Локальні дані не змінено.");return}await push(local);return}
   await window.OSETRRestoreCloudData(remoteData);status("Дані відновлено з хмари.");
  }else{
   if(restoreOnly)throw new Error("Хмарної копії ще немає.");
   salt=random(16);cryptoKey=await derive(pass,salt);serverVersion=0;
   const data=window.OSETRCurrentData?.();if(!data)throw new Error("Не вдалося прочитати фінансові дані цього пристрою.");
   await push(data,true);
  }
 }catch(e){status(e.message||"Помилка хмарного резервування.",true)}
 finally{busy=false}
}
async function sendLink(){try{const email=$("cloudEmail")?.value.trim();if(!email)throw new Error("Вкажи email.");const {error}=await auth.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname+"?open=chat"}});if(error)throw error;status("Посилання надіслано. Відкрий лист на цьому пристрої, потім повернись сюди.");}catch(e){status(e.message,true)}}
function schedule(data,delay=1800){if(!cryptoKey||!data)return;clearTimeout(timer);timer=setTimeout(async()=>{if(busy){schedule(data);return}try{busy=true;await push(data)}catch(e){status(e.message,true);if(navigator.onLine){const next=retryDelay;retryDelay=Math.min(60000,retryDelay*2);schedule(window.OSETRCurrentData?.()||data,next)}}finally{busy=false}},delay)}
window.addEventListener("online",()=>{if(cryptoKey){retryDelay=3000;schedule(window.OSETRCurrentData?.())}});
$("cloudSendLink")?.addEventListener("click",sendLink);
$("cloudEnable")?.addEventListener("click",()=>unlockAndSync(false));
$("cloudRestore")?.addEventListener("click",()=>unlockAndSync(true));
$("cloudSignOut")?.addEventListener("click",async()=>{try{await auth.auth.signOut();cryptoKey=null;salt=null;serverVersion=0;clearTimeout(timer);if($("cloudPassphrase"))$("cloudPassphrase").value="";status("Вихід виконано. Зашифрована копія в хмарі не видалена.");}catch(e){status(e.message||"Не вдалося вийти.",true)}});
const {data,error}=await auth.auth.getSession().catch(e=>({data:{session:null},error:e}));
if(error)status(error.message,true);
else if(data?.session)status("Вхід виконано · введи фразу шифрування та увімкни захищену копію.");
window.OSETRCloudSync=Object.freeze({schedule});
