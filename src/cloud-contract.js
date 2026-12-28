/* ONYX Cloud integration boundary.
 * This module deliberately performs no network requests and stores no credentials.
 * Local-first storage remains authoritative until the cloud layer is explicitly enabled.
 */
(function(root){
 'use strict';
 const VERSION=1;
 function validateConfig(config){
  const value=config||{},endpoint=String(value.url||'').trim(),publicKey=String(value.anonKey||'').trim();
  if(!endpoint&&!publicKey)return {valid:false,configured:false,errors:[]};
  const errors=[];let parsed;
  try{parsed=new URL(endpoint)}catch(e){errors.push('Некоректна адреса ONYX Cloud')}
  if(parsed&&parsed.protocol!=='https:')errors.push('Хмарне з’єднання дозволене лише через HTTPS');
  if(!publicKey)errors.push('Відсутній публічний ключ клієнта');
  if(publicKey&&/(service_role|secret)/i.test(publicKey))errors.push('Секретний серверний ключ не можна використовувати у клієнті');
  return {valid:errors.length===0,configured:true,errors};
 }
 function status(config){
  const result=validateConfig(config);
  return Object.freeze({mode:'local-first',enabled:false,configured:result.configured&&result.valid,connected:false,syncState:'disabled',message:'Локальне збереження активне. Хмарну синхронізацію ще не ввімкнено.',configErrors:result.errors.slice()});
 }
 function createEncryptedSnapshotEnvelope(input){
  const value=input||{};
  if(typeof value.ciphertext!=='string'||!value.ciphertext)throw new TypeError('Потрібен зашифрований payload');
  if(typeof value.nonce!=='string'||!value.nonce)throw new TypeError('Потрібен nonce шифрування');
  if(typeof value.kdfSalt!=='string'||!value.kdfSalt)throw new TypeError('Потрібна сіль виведення ключа');
  const schemaVersion=Number(value.schemaVersion);
  if(!Number.isInteger(schemaVersion)||schemaVersion<1)throw new TypeError('Некоректна версія схеми');
  return Object.freeze({envelopeVersion:VERSION,schemaVersion,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA-256',ciphertext:value.ciphertext,nonce:value.nonce,kdfSalt:value.kdfSalt,keyVersion:Number.isInteger(value.keyVersion)&&value.keyVersion>0?value.keyVersion:1,clientRevision:String(value.clientRevision||'')});
 }
 root.ONYXCloudContract=Object.freeze({version:VERSION,validateConfig,status,createEncryptedSnapshotEnvelope});
})(typeof globalThis!=='undefined'?globalThis:this);
