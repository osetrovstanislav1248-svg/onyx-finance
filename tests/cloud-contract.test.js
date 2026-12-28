const test=require('node:test');
const assert=require('node:assert/strict');
require('../src/cloud-contract.js');
const cloud=globalThis.ONYXCloudContract;

test('cloud stays disabled and local-first without configuration',()=>{
 const state=cloud.status();
 assert.equal(state.mode,'local-first');
 assert.equal(state.enabled,false);
 assert.equal(state.connected,false);
 assert.equal(state.syncState,'disabled');
 assert.equal(state.configured,false);
});

test('cloud config requires HTTPS and a public client key',()=>{
 assert.equal(cloud.validateConfig({url:'http://cloud.example',anonKey:'public-key'}).valid,false);
 assert.equal(cloud.validateConfig({url:'https://cloud.example',anonKey:''}).valid,false);
 assert.equal(cloud.validateConfig({url:'https://cloud.example',anonKey:'service_role-secret'}).valid,false);
 assert.equal(cloud.validateConfig({url:'https://cloud.example',anonKey:'public-anon-key'}).valid,true);
});

test('encrypted snapshot envelope requires ciphertext, nonce, salt and schema version',()=>{
 assert.throws(()=>cloud.createEncryptedSnapshotEnvelope({}),/зашифрований payload/);
 assert.throws(()=>cloud.createEncryptedSnapshotEnvelope({ciphertext:'abc'}),/nonce/);
 assert.throws(()=>cloud.createEncryptedSnapshotEnvelope({ciphertext:'abc',nonce:'n'}),/сіль/);
 const envelope=cloud.createEncryptedSnapshotEnvelope({ciphertext:'ciphertext',nonce:'nonce',kdfSalt:'salt',schemaVersion:2});
 assert.equal(envelope.algorithm,'AES-256-GCM');
 assert.equal(envelope.kdf,'PBKDF2-SHA-256');
 assert.equal(envelope.schemaVersion,2);
 assert.equal(Object.isFrozen(envelope),true);
});
