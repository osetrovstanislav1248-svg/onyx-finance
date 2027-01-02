const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const client = fs.readFileSync('src/monobank-client.js', 'utf8');
const edge = fs.readFileSync('supabase/functions/monobank-connection/index.ts', 'utf8');
const shared = fs.readFileSync('supabase/functions/_shared/monobank.ts', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');

test('Email magic-link returns to the Monobank connection screen after PKCE confirmation', () => {
  const auth = fs.readFileSync('src/supabase-auth-lite.js', 'utf8');
  assert.match(client, /emailRedirectTo:window\.location\.origin\+window\.location\.pathname\+"\?open=assets"/);
  assert.match(auth, /options\.emailRedirectTo \|\| \(location\.origin \+ location\.pathname \+ "\?open=assets"\)/);
  assert.match(html, /new URLSearchParams\(location\.search\)\.get\('open'\)==='assets'\?'assets':'home'/);
  assert.match(auth, /url\.searchParams\.delete\("code"\)/);
});

test('Monobank API token is sent only to the authenticated backend and cleared from the form', () => {
  assert.match(client, /callFunction\("connect",\s*\{token\}\)/);
  assert.match(client, /if\(input\)input\.value=""/);
  assert.doesNotMatch(client, /localStorage\.(?:setItem|getItem)\([^)]*(?:token|bank)/i);
  assert.doesNotMatch(client, /sessionStorage\.(?:setItem|getItem)\([^)]*(?:token|bank)/i);
  assert.match(client, /cache:"no-store"/);
  assert.match(client, /credentials:"omit"/);
});

test('Bank account identifiers stay server-side behind stable HMAC-derived references', () => {
  assert.match(edge, /name: "HKDF"/);
  assert.match(edge, /ref: await opaqueAccountRef\(item\.id, user\.id\)/);
  assert.match(edge, /externalAccountId: accountRef/);
  assert.match(edge, /encodeURIComponent\(account\.id\)/);
  const summary = edge.match(/function safeAccountSummary\([\s\S]*?\n\}/)?.[0] || '';
  assert.ok(summary);
  assert.doesNotMatch(summary, /id:\s*item\.id/);
});

test('A truncated statement cannot be imported partially', () => {
  assert.match(client, /state\.truncated=result\.truncated===true/);
  assert.match(client, /if\(state\.truncated\)/);
  assert.match(client, /el\.id==="monoImportButton"&&state\.truncated/);
});

test('The PWA exposes a review-first Monobank flow without enabling payment actions', () => {
  assert.match(html, /id="monoAuthForm"/);
  assert.match(html, /id="monoConnectForm"/);
  assert.match(client, /data-mono-category=/);
  assert.match(html, /На першому етапі імпортуються проведені покупки, банківські комісії та перекази між власними рахунками/);
  assert.match(html, /лише читання/);
  assert.doesNotMatch(client, /personal\/payment|personal\/statement\/.*POST/i);
});

test('Sign-out clears bank statement data from the active interface', () => {
  assert.match(client, /state\.preview=\[\];state\.truncated=false;renderBankAccounts\(\);renderPreview\(\)/);
  assert.match(client, /KWD має 3 знаки після коми/);
});


test('Monobank first-stage expense review supports manual classification and future income remains separate', () => {
  assert.match(client, /const incoming=tx.amountMinor>0/);
  assert.match(client, /canReview=!incoming&&tx.amountMinor<0&&tx.status==="booked"/);
  assert.match(client, /data-mono-kind=/);
  assert.match(client, /reviewType==="ignore"/);
  assert.match(html, /createTransfer\(\{id:row\.id,from:account\.id,to:destination\.id/);
  assert.match(html, /Надходження, депозити й облігації — наступним етапом/);
});

test('Monobank statement review requires explicit classification and supports own-account transfers', () => {
  assert.match(client, /data-mono-kind=/);
  assert.match(client, /value="own_transfer">Переказ між моїми рахунками/);
  assert.match(client, /value="fee">Банківська комісія/);
  assert.match(client, /Для кожної проведеної витрати обери тип операції/);
  assert.match(html, /createTransfer\(\{id:row\.id,from:account\.id,to:destination\.id/);
  assert.match(html, /source:'bank-import',providerId:row\.providerId/);
  assert.match(client, /Власні перекази змінять залишки двох рахунків/);
});

test('Monobank normalized statement preserves counterparty and MCC metadata for human review', () => {
  assert.match(shared, /mcc: item\.mcc != null && Number\.isInteger/);
  assert.match(shared, /counterIban:/);
  assert.match(shared, /counterEdrpou:/);
});

test('Historical Monobank statement ranges are documented and API-window bounded', () => {
  assert.match(html, /Можна вибрати й минулі дати/);
  assert.match(client, /to-from>31\*86400\+3600/);
});

test('Monobank remembers the reviewed cursor and checks for missed transactions after reconnect', () => {
  assert.match(client, /function cursorKey\(ref\)/);
  assert.match(client, /function markReviewedThrough\(\)/);
  assert.match(client, /async function catchUpMissed\(\)/);
  assert.match(client, /window\.addEventListener\("online"/);
  assert.match(client, /localStorage\.setItem\(requestKey\(ext\.ref\)/);
  assert.match(client, /last-7\*86400/);
});

test('Monobank can record outgoing transfers to other people without counting them as expenses', () => {
  assert.match(client, /value="external_transfer">Переказ іншій людині \/ на інший банк/);
  assert.match(html, /type:'transfer',from:account\.id,to:null/);
  assert.match(html, /externalRecipientName:String\(row\.counterpartyName/);
  assert.match(html, /external=!x\.to/);
  assert.match(html, /ops\.filter\(x=>x\.type!=='transfer'&&\(x\.kind\|\|x\.k\)==='expense'\)/);
});

test('External bank transfers are visible in history search and CSV without a fake destination balance', () => {
  assert.match(html, /x\.externalRecipientName\|\|''/);
  assert.match(html, /x\.to\?\(x\.destinationAmount\?\?x\.amount\):''/);
  assert.match(client, /value="external_transfer"/);
});


test('Server readiness diagnostics never invite token entry when encryption is unavailable', () => {
  assert.match(client, /diagnostics\.encryptionKey===\"missing\"/);
  assert.match(client, /серверний ключ шифрування Monobank не налаштований\. Токен поки не вводь/);
  assert.match(client, /Сервер OSETR готовий: авторизація, база та шифрування доступні\. Можна підключати Monobank/);
  assert.match(edge, /function encryptionKeyConfigured\(\): boolean/);
  assert.match(edge, /encryptionKey: encryptionKeyConfigured\(\) \? \"ok\" : \"missing\"/);
});

test('Connected-state diagnostics are reported only after authenticated database checks', () => {
  assert.match(edge, /auth\.getUser\(authorization\.slice\(7\)\)/);
  assert.match(edge, /diagnostics: \{ authenticated: true, database: \"ok\", appOrigin: \"ok\", encryptionKey:/);
  assert.match(client, /Monobank підключено\. Авторизація, база та серверне шифрування перевірені/);
});

test('Monobank review cursor advances only across contiguous ranges', () => {
  const vm = require('node:vm');
  const keyFn = client.match(/function cursorKey\(ref\)\{[^\n]*\}/)?.[0];
  const fn = client.match(/function markReviewedThrough\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(keyFn);
  assert.ok(fn);
  const store = new Map();
  const state = { loadedRange: null };
  const ctx = {state, localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}};
  vm.runInNewContext(keyFn + '\n' + fn + '\nthis.advance=markReviewedThrough;',ctx);
  const review=(from,to)=>{state.loadedRange={accountRef:'a',from,to};ctx.advance();return store.get('osetr-monobank-reviewed-through:a');};
  assert.equal(review(0,900),undefined);
  assert.equal(review(100,200),'200');
  assert.equal(review(300,250),'200');
  assert.equal(review(400,500),'200');
  assert.equal(review(150,250),'250');
  assert.equal(review(251,300),'300');
  assert.equal(review(100,150),'300');
  assert.equal(review(0,900),'300');
});

test("Monobank dynamic transaction HTML escapes bank-provided text",()=>{
 assert.match(client,/const esc = value => String\(value \?\? ""\)\.replace/);
 assert.match(client,/esc\(tx\.description\)/);
 assert.match(client,/esc\(tx\.counterpartyName\)/);
 assert.match(client,/esc\(money\(/);
});
