/* OSETR — versioned backup envelope with strict SHA-256 integrity checks.
 * Legacy v1/raw backups remain importable; new exports require Web Crypto.
 */
(function(root){
 'use strict';
 const MAX_DEPTH=80,MAX_NODES=250000,MAX_BYTES=10*1024*1024;
 function inspectJson(value){
  let nodes=0;
  const seen=new Set();
  function walk(v,depth){
   if(++nodes>MAX_NODES)throw new Error('У резервній копії забагато елементів.');
   if(depth>MAX_DEPTH)throw new Error('Структура резервної копії занадто глибока.');
   if(v===null||typeof v==='string'||typeof v==='boolean')return;
   if(typeof v==='number'){if(!Number.isFinite(v))throw new Error('Резервна копія містить некоректне число.');return;}
   if(typeof v!=='object')throw new Error('Резервна копія містить непідтримувані дані.');
   if(seen.has(v))throw new Error('Дані резервної копії містять циклічне посилання.');
   seen.add(v);
   if(!Array.isArray(v)){
    const proto=Object.getPrototypeOf(v);
    if(proto!==Object.prototype&&proto!==null)throw new Error('Резервна копія містить непідтримуваний тип об’єкта.');
    for(const key of Object.keys(v)){
     if(key==='__proto__')throw new Error('Резервна копія містить небезпечне поле __proto__.');
     walk(v[key],depth+1);
    }
   }else for(const item of v)walk(item,depth+1);
   seen.delete(v);
  }
  walk(value,0);
 }
 function cloneJson(value){
  inspectJson(value);
  const text=JSON.stringify(value);
  if(typeof text!=='string'||text.length>MAX_BYTES)throw new Error('Резервна копія перевищує дозволений розмір 10 МБ.');
  return JSON.parse(text);
 }
 async function checksum(value){
  if(!root.crypto||!root.crypto.subtle||typeof root.TextEncoder!=='function')throw new Error('Для контрольної суми потрібен захищений контекст із Web Crypto (HTTPS).');
  const bytes=new root.TextEncoder().encode(JSON.stringify(value));
  const hash=await root.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 async function create(data,createdAt){
  if(!data||typeof data!=='object'||Array.isArray(data))throw new TypeError('Немає коректних даних для резервної копії.');
  const copy=cloneJson(data);
  const digest=await checksum(copy);
  const timestamp=createdAt||new Date().toISOString();
  if(!Number.isFinite(Date.parse(timestamp)))throw new TypeError('Некоректна дата створення резервної копії.');
  return {app:'OSETR',backupVersion:2,createdAt:timestamp,checksum:{algorithm:'SHA-256',value:digest},data:copy};
 }
 async function verify(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new TypeError('Файл резервної копії має бути JSON-об’єктом.');
  if(raw.app!=null&&!['OSETR','ONYX Finance'].includes(raw.app))throw new Error('Цей файл не є резервною копією OSETR.');
  const version=raw.backupVersion==null?0:Number(raw.backupVersion);
  if(!Number.isInteger(version)||version<0)throw new Error('Некоректна версія формату резервної копії.');
  if(version>2)throw new Error('Ця резервна копія створена новішою версією ONYX. Онови застосунок перед відновленням.');
  if(version>=2){
   if(!raw.data||typeof raw.data!=='object'||Array.isArray(raw.data)||!raw.checksum||raw.checksum.algorithm!=='SHA-256'||typeof raw.checksum.value!=='string'||!/^[a-f0-9]{64}$/.test(raw.checksum.value))throw new Error('У резервній копії відсутня коректна контрольна сума.');
   if(raw.createdAt!=null&&!Number.isFinite(Date.parse(raw.createdAt)))throw new Error('У резервній копії некоректна дата створення.');
   const data=cloneJson(raw.data);
   const actual=await checksum(data);
   if(actual!==raw.checksum.value)throw new Error('Контрольна сума SHA-256 не збігається. Файл пошкоджений або змінений; відновлення скасовано.');
   return {data,verified:true,algorithm:'SHA-256',version,createdAt:raw.createdAt||null};
  }
  const legacyData=['OSETR','ONYX Finance'].includes(raw.app)&&raw.data&&typeof raw.data==='object'?raw.data:raw;
  return {data:cloneJson(legacyData),verified:false,legacy:true,version:version||1,createdAt:raw.createdAt||null};
 }
 root.ONYXBackup=Object.freeze({create,verify});
})(typeof globalThis!=='undefined'?globalThis:this);
