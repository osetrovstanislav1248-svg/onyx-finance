const test=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
globalThis.crypto=webcrypto;
globalThis.TextEncoder=require('node:util').TextEncoder;
require('../src/backup.js');
const backup=globalThis.ONYXBackup;

test('creates a version 2 backup with a verifiable SHA-256 checksum',async()=>{
 const data={schemaVersion:4,accounts:[{id:'cash'}],ops:[{id:'op1',n:25}],settings:{wishlist:[]}};
 const file=await backup.create(data,'2026-12-27T12:00:00.000Z');
 assert.equal(file.app,'OSETR');
 assert.equal(file.backupVersion,2);
 assert.equal(file.checksum.algorithm,'SHA-256');
 const result=await backup.verify(JSON.parse(JSON.stringify(file)));
 assert.equal(result.verified,true);
 assert.deepEqual(result.data,data);
 assert.equal(result.createdAt,'2026-12-27T12:00:00.000Z');
});

test('rejects a modified backup before restore',async()=>{
 const file=await backup.create({accounts:[],ops:[],assets:[]});
 file.data.ops.push({id:'tampered'});
 await assert.rejects(()=>backup.verify(file),/Контрольна сума SHA-256 не збігається/);
});

test('rejects a version 2 backup with a missing or malformed checksum',async()=>{
 await assert.rejects(()=>backup.verify({app:'OSETR',backupVersion:2,data:{}}),/відсутня коректна контрольна сума/);
 await assert.rejects(()=>backup.verify({app:'OSETR',backupVersion:2,data:{},checksum:{algorithm:'SHA-256',value:'xyz'}}),/відсутня коректна контрольна сума/);
});

test('keeps legacy ONYX and OSETR version 1 backups importable',async()=>{
 const data={accounts:[],ops:[],assets:[]};
 for (const app of ['ONYX Finance','OSETR']) {
  const result=await backup.verify({app,backupVersion:1,data});
  assert.equal(result.verified,false);
  assert.equal(result.legacy,true);
  assert.deepEqual(result.data,data);
 }
});

test('keeps raw legacy JSON backups importable',async()=>{
 const data={accounts:[],ops:[],assets:[]};
 const result=await backup.verify(data);
 assert.equal(result.legacy,true);
 assert.deepEqual(result.data,data);
});

test('does not silently import backups from a future or malformed format',async()=>{
 await assert.rejects(()=>backup.verify({backupVersion:3}),/новішою версією/);
 await assert.rejects(()=>backup.verify({app:'Other Finance',backupVersion:2}),/не є резервною копією OSETR/);
 await assert.rejects(()=>backup.verify({app:'OSETR',backupVersion:'bad'}),/Некоректна версія/);
});

test('rejects malformed creation dates and invalid numeric values',async()=>{
 await assert.rejects(()=>backup.create({balance:NaN}),/некоректне число/);
 await assert.rejects(()=>backup.create({accounts:[]},'not-a-date'),/Некоректна дата/);
});

test('rejects unsafe prototype keys and excessive nesting',async()=>{
 const unsafe=JSON.parse('{"__proto__":{"polluted":true}}');
 await assert.rejects(()=>backup.create(unsafe),/небезпечне поле __proto__/);
 let nested={},cursor=nested;
 for(let i=0;i<82;i++){cursor.child={};cursor=cursor.child;}
 await assert.rejects(()=>backup.create(nested),/занадто глибока/);
});

test('does not mutate source data while creating or verifying backups',async()=>{
 const data={accounts:[{id:'cash'}],ops:[],assets:[]};
 const before=JSON.stringify(data);
 const file=await backup.create(data);
 await backup.verify(file);
 assert.equal(JSON.stringify(data),before);
});
