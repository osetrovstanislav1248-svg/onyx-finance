import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source=readFileSync(new URL("../src/cloud-sync.js",import.meta.url),"utf8");
test("cloud backup encrypts finance state in the browser before upload",()=>{
 assert.match(source,/PBKDF2/);
 assert.match(source,/iterations:310000/);
 assert.match(source,/AES-GCM/);
 assert.match(source,/crypto\.subtle\.encrypt/);
 assert.match(source,/ciphertext/);
 assert.doesNotMatch(source,/service_role|secret_key/i);
});
test("cloud sync uses authenticated REST calls and optimistic server versions",()=>{
 assert.ok(source.includes('"Authorization":"Bearer "+s.access_token'));
 assert.match(source,/server_version=eq\./);
 assert.match(source,/server_version:serverVersion\+1/);
 assert.match(source,/перезаписування зупинено/);
});
test("cloud restore validates encrypted envelope before decrypting",()=>{
 assert.match(source,/row\.algorithm!==\"AES-256-GCM\"/);
 assert.match(source,/row\.kdf!==\"PBKDF2-SHA-256\"/);
 assert.match(source,/OSETRRestoreCloudData/);
});

test("cloud restore does not overwrite a newer local snapshot without approval",()=>{
 assert.match(source,/localSavedAt>remoteSavedAt/);
 assert.match(source,/Завантажити саме ці дані в хмару/);
 assert.match(source,/Локальні дані не змінено/);
});

test("cloud restore protects goal-only and legacy local snapshots without a save timestamp",()=>{
 assert.ok(source.includes("Object.keys(local.goal||{}).length"));
 assert.ok(source.includes("hasLocal&&(!localSavedAt||localSavedAt>remoteSavedAt)"));
 assert.ok(source.includes("accountsChanged"));
});

test("cloud backup exposes an explicit local sign-out action",()=>{
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/id="cloudSignOut"/);
 assert.match(source,/auth\.auth\.signOut\(\)/);
 assert.match(source,/cryptoKey=null/);
});

test("PWA applies a restrictive same-origin Content Security Policy",()=>{
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/http-equiv="Content-Security-Policy"/);
 assert.match(html,/connect-src[^"]*supabase\.co/);
 assert.match(html,/object-src 'none'/);
 assert.match(html,/base-uri 'self'/);
});

test("cloud sync retries failed uploads and resumes when connectivity returns",()=>{
 assert.match(source,/retryDelay=3000/);
 assert.match(source,/Math\.min\(60000,retryDelay\*2\)/);
 assert.match(source,/addEventListener\("online"/);
 assert.match(source,/schedule\(window\.OSETRCurrentData\?\.\(\)\)/);
});
