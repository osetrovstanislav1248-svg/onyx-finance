/* ONYX Finance — versioned backup envelope with SHA-256 integrity verification.
 * Legacy v1/raw backups remain importable; new exports require Web Crypto.
 */
(function(root){
 'use strict';
 async function checksum(value){
  if(!root.crypto||!root.crypto.subtle||typeof root.TextEncoder!=='function')throw new Error('Для контрольної суми потрібен захищений контекст із Web Crypto (HTTPS).');
  const bytes=new root.TextEncoder().encode(JSON.stringify(value));
  const hash=await root.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 async function create(data,createdAt){
  if(!data||typeof data!=='object'||Array.isArray(data))throw new TypeError('Немає коректних даних для резервної копії.');
  const copy=JSON.parse(JSON.stringify(data));
  const digest=await checksum(copy);
  return {app:'ONYX Finance',backupVersion:2,createdAt:createdAt||new Date().toISOString(),checksum:{algorithm:'SHA-256',value:digest},data:copy};
 }
 async function verify(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new TypeError('Файл резервної копії має бути JSON-об’єктом.');
  if(Number(raw.backupVersion)>2)throw new Error('Ця резервна копія створена новішою версією ONYX. Онови застосунок перед відновленням.');
  if(Number(raw.backupVersion)>=2){
   if(!raw.data||!raw.checksum||raw.checksum.algorithm!=='SHA-256'||typeof raw.checksum.value!=='string')throw new Error('У резервній копії відсутня коректна контрольна сума.');
   const actual=await checksum(raw.data);
   if(actual!==raw.checksum.value)throw new Error('Контрольна сума SHA-256 не збігається. Файл пошкоджений або змінений; відновлення скасовано.');
   return {data:raw.data,verified:true,algorithm:'SHA-256'};
  }
  return {data:raw.app==='ONYX Finance'&&raw.data&&typeof raw.data==='object'?raw.data:raw,verified:false,legacy:true};
 }
 root.ONYXBackup=Object.freeze({create,verify});
})(typeof globalThis!=='undefined'?globalThis:this);
