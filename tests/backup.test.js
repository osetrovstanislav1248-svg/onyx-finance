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
 assert.equal(file.backupVersion,2);
 assert.equal(file.checksum.algorithm,'SHA-256');
 const result=await backup.verify(JSON.parse(JSON.stringify(file)));
 assert.equal(result.verified,true);
 assert.deepEqual(result.data,data);
});

test('rejects a modified backup before restore',async()=>{
 const file=await backup.create({accounts:[],ops:[],assets:[]});
 file.data.ops.push({id:'tampered'});
 await assert.rejects(()=>backup.verify(file),/Контрольна сума SHA-256 не збігається/);
});

test('rejects a version 2 backup with a missing checksum',async()=>{
 await assert.rejects(()=>backup.verify({app:'ONYX Finance',backupVersion:2,data:{}}),/відсутня коректна контрольна сума/);
});

test('keeps legacy version 1 backups importable',async()=>{
 const data={accounts:[],ops:[],assets:[]};
 const result=await backup.verify({app:'ONYX Finance',backupVersion:1,data});
 assert.equal(result.verified,false);
 assert.equal(result.legacy,true);
 assert.deepEqual(result.data,data);
});

test('does not silently import backups from a future format',async()=>{
 await assert.rejects(()=>backup.verify({backupVersion:3}),/новішою версією/);
});
