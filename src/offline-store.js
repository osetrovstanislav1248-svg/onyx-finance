/* ONYX Finance — durable offline mirror and future-sync outbox.
 * localStorage remains the synchronous compatibility layer; IndexedDB stores an
 * atomic latest snapshot plus one coalesced pending full-state change.
 * Nothing is uploaded by this module.
 */
(function(root){
 'use strict';
 const DB_NAME='onyx-finance-local',DB_VERSION=1,STATE_STORE='state',OUTBOX_STORE='outbox',META_STORE='meta';
 const STATE_ID='latest',OUTBOX_ID='local-state';
 let dbPromise=null,writeChain=Promise.resolve(),clientId=null;
 function getClientId(){
  if(clientId)return clientId;
  try{clientId=root.localStorage.getItem('onyx_client_id')}catch(e){}
  if(!clientId){clientId='onyx-'+(root.crypto&&root.crypto.randomUUID?root.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));try{root.localStorage.setItem('onyx_client_id',clientId)}catch(e){}}
  return clientId;
 }
 function open(){
  if(!root.indexedDB)return Promise.reject(new Error('IndexedDB недоступний'));
  if(dbPromise)return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
   const request=root.indexedDB.open(DB_NAME,DB_VERSION);
   request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STATE_STORE))db.createObjectStore(STATE_STORE,{keyPath:'id'});if(!db.objectStoreNames.contains(OUTBOX_STORE))db.createObjectStore(OUTBOX_STORE,{keyPath:'id'});if(!db.objectStoreNames.contains(META_STORE))db.createObjectStore(META_STORE,{keyPath:'key'})};
   request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();dbPromise=null};resolve(db)};
   request.onerror=()=>{dbPromise=null;reject(request.error||new Error('Не вдалося відкрити IndexedDB'))};
   request.onblocked=()=>{dbPromise=null;reject(new Error('Оновлення локального сховища заблоковане іншою вкладкою'))};
  });
  return dbPromise;
 }
 function transactionDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error||new Error('Помилка транзакції IndexedDB'));tx.onabort=()=>reject(tx.error||new Error('Транзакцію IndexedDB скасовано'))})}
 function createTransaction(db,stores,mode){if(mode==='readwrite'){try{return db.transaction(stores,mode,{durability:'strict'})}catch(e){}}return db.transaction(stores,mode)}
 function requestValue(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('Помилка читання IndexedDB'))})}
 async function digest(json){
  if(root.crypto&&root.crypto.subtle&&root.crypto.subtle.digest){const bytes=new TextEncoder().encode(json),hash=await root.crypto.subtle.digest('SHA-256',bytes);return {algorithm:'SHA-256',value:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')}}
  let h=2166136261;for(let i=0;i<json.length;i++){h^=json.charCodeAt(i);h=Math.imul(h,16777619)}
  return {algorithm:'FNV-1a-32',value:(h>>>0).toString(16).padStart(8,'0')};
 }
 async function persist(snapshot,options){
  const opts=options||{},savedAt=Number(opts.savedAt)||Date.now(),json=JSON.stringify(snapshot);
  if(typeof json!=='string')throw new TypeError('Не вдалося серіалізувати дані ONYX');
  const payload=JSON.parse(json);
  writeChain=writeChain.catch(()=>{}).then(async()=>{
   const checksum=await digest(json);
   const revision=savedAt+'-'+(root.crypto&&root.crypto.randomUUID?root.crypto.randomUUID():Math.random().toString(36).slice(2));
   const record={id:STATE_ID,clientId:getClientId(),revision,savedAt,schemaVersion:Number(payload&&payload.schemaVersion)||1,checksum,payload};
   const pending={id:OUTBOX_ID,clientId:getClientId(),revision,savedAt,createdAt:new Date(savedAt).toISOString(),schemaVersion:record.schemaVersion,checksum,checksumAlgorithm:checksum.algorithm,status:'pending',kind:'full-snapshot',payloadRef:STATE_ID};
   const db=await open(),tx=createTransaction(db,[STATE_STORE,OUTBOX_STORE,META_STORE],'readwrite'),done=transactionDone(tx);
   tx.objectStore(STATE_STORE).put(record);
   tx.objectStore(OUTBOX_STORE).put(pending);
   tx.objectStore(META_STORE).put({key:'lastLocalWriteAt',value:savedAt});
   await done;
   return {revision,savedAt,checksum,pending:true};
  });
  return writeChain;
 }
 async function readLatest(){
  const db=await open(),tx=db.transaction(STATE_STORE,'readonly'),req=tx.objectStore(STATE_STORE).get(STATE_ID);
  const done=transactionDone(tx),result=await requestValue(req);await done;
  if(!result)return null;
  const json=JSON.stringify(result.payload),actual=await digest(json);
  if(actual.value!==result.checksum.value||actual.algorithm!==result.checksum.algorithm)throw new Error('Контрольна сума локальної копії не збігається');
  return result;
 }
 async function listPending(){
  const db=await open(),tx=db.transaction(OUTBOX_STORE,'readonly'),req=tx.objectStore(OUTBOX_STORE).getAll();
  const done=transactionDone(tx),rows=await requestValue(req);await done;return rows||[];
 }
 async function acknowledge(revision){
  const db=await open(),tx=createTransaction(db,OUTBOX_STORE,'readwrite'),done=transactionDone(tx),store=tx.objectStore(OUTBOX_STORE),current=await requestValue(store.get(OUTBOX_ID));
  if(current&&current.revision===revision)store.delete(OUTBOX_ID);
  await done;return Boolean(current&&current.revision===revision);
 }
 async function initialize(initialSnapshot,localSavedAt){
  // A failed earlier initialization must not permanently poison the write queue.
  writeChain=writeChain.catch(()=>{}).then(async()=>{
  let persistentStorage=false;
  try{if(root.navigator&&root.navigator.storage&&root.navigator.storage.persist)persistentStorage=await root.navigator.storage.persist()}catch(e){}
  const db=await open();
  const readTx=db.transaction(STATE_STORE,'readonly'),readDone=transactionDone(readTx),existing=await requestValue(readTx.objectStore(STATE_STORE).get(STATE_ID));await readDone;
  if(!existing){
   const json=JSON.stringify(initialSnapshot),payload=JSON.parse(json),checksum=await digest(json),savedAt=Number(localSavedAt)||Date.now();
   const tx=createTransaction(db,[STATE_STORE,META_STORE],'readwrite');
   tx.objectStore(STATE_STORE).put({id:STATE_ID,clientId:getClientId(),revision:'baseline-'+savedAt,savedAt,schemaVersion:Number(payload&&payload.schemaVersion)||1,checksum,payload});
   tx.objectStore(META_STORE).put({key:'lastLocalWriteAt',value:savedAt});
   await transactionDone(tx);
   return {snapshot:null,restored:false,persistentStorage,hasIndexedDB:true};
  }
  const localTime=Number(localSavedAt)||0;
  let latest=null,latestError=null;
  try{latest=await readLatest()}catch(error){latestError=error}
  if(latestError){
   // A checksum failure must never cause a possibly newer IndexedDB-only copy to be overwritten.
   // Repair it only when the intact localStorage snapshot is at least as recent as the damaged record.
   if(!localTime||localTime<Number(existing.savedAt||0))throw latestError;
   const json=JSON.stringify(initialSnapshot),payload=JSON.parse(json),checksum=await digest(json),savedAt=localTime;
   const revision='recovered-'+savedAt+'-'+(root.crypto&&root.crypto.randomUUID?root.crypto.randomUUID():Math.random().toString(36).slice(2));
   const record={id:STATE_ID,clientId:getClientId(),revision,savedAt,schemaVersion:Number(payload&&payload.schemaVersion)||1,checksum,payload};
   const pending={id:OUTBOX_ID,clientId:getClientId(),revision,savedAt,createdAt:new Date(savedAt).toISOString(),schemaVersion:record.schemaVersion,checksum,checksumAlgorithm:checksum.algorithm,status:'pending',kind:'full-snapshot',payloadRef:STATE_ID};
   const tx=createTransaction(db,[STATE_STORE,OUTBOX_STORE,META_STORE],'readwrite');
   tx.objectStore(STATE_STORE).put(record);
   tx.objectStore(OUTBOX_STORE).put(pending);
   tx.objectStore(META_STORE).put({key:'lastLocalWriteAt',value:savedAt});
   await transactionDone(tx);
   return {snapshot:null,restored:false,persistentStorage,hasIndexedDB:true,savedAt,recoveredCorrupt:true};
  }
  if(latest&&latest.savedAt>localTime)return {snapshot:latest.payload,restored:true,persistentStorage,hasIndexedDB:true,savedAt:latest.savedAt};
  if(latest&&localTime>=latest.savedAt&&JSON.stringify(initialSnapshot)!==JSON.stringify(latest.payload)){
   // localStorage is newer (or ties but differs): preserve that exact snapshot and
   // ensure it is represented in the outbox even if the browser closed before IDB completed.
   const json=JSON.stringify(initialSnapshot),payload=JSON.parse(json),checksum=await digest(json);
   const revision='local-recovery-'+localTime+'-'+(root.crypto&&root.crypto.randomUUID?root.crypto.randomUUID():Math.random().toString(36).slice(2));
   const tx=createTransaction(db,[STATE_STORE,OUTBOX_STORE,META_STORE],'readwrite'),done=transactionDone(tx);
   const record={id:STATE_ID,clientId:getClientId(),revision,savedAt:localTime,schemaVersion:Number(payload&&payload.schemaVersion)||1,checksum,payload};
   const pending={id:OUTBOX_ID,clientId:getClientId(),revision,savedAt:localTime,createdAt:new Date(localTime).toISOString(),schemaVersion:record.schemaVersion,checksum,checksumAlgorithm:checksum.algorithm,status:'pending',kind:'full-snapshot',payloadRef:STATE_ID};
   tx.objectStore(STATE_STORE).put(record);
   tx.objectStore(OUTBOX_STORE).put(pending);
   tx.objectStore(META_STORE).put({key:'lastLocalWriteAt',value:localTime});
   await done;
  }
  return {snapshot:null,restored:false,persistentStorage,hasIndexedDB:true,savedAt:Math.max(localTime,latest&&latest.savedAt||0)};
  });
  return writeChain;
 }
 async function diagnostics(){
  const pending=await listPending();let estimate=null;
  try{if(root.navigator&&root.navigator.storage&&root.navigator.storage.estimate)estimate=await root.navigator.storage.estimate()}catch(e){}
  return {hasIndexedDB:true,pendingCount:pending.length,pending:pending.map(x=>({revision:x.revision,savedAt:x.savedAt,status:x.status,checksumAlgorithm:x.checksumAlgorithm})),quota:estimate&&estimate.quota||null,usage:estimate&&estimate.usage||null,clientId:getClientId()};
 }
 root.ONYXOfflineStore=Object.freeze({open,initialize,persist,readLatest,listPending,acknowledge,diagnostics,getClientId});
})(typeof globalThis!=='undefined'?globalThis:this);
