import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { normalizeStatementRows, validateStatementWindow } from "../_shared/monobank.ts";

const PROVIDER = "monobank";
const API_URL = "https://api.monobank.ua/personal/client-info";
const encoder = new TextEncoder();

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };
}
function response(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
function b64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromB64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
function encryptionKeyConfigured(): boolean {
  try { return fromB64(Deno.env.get("BANK_TOKEN_ENCRYPTION_KEY") || "").length === 32; }
  catch { return false; }
}
async function encryptPayload(payload: unknown, userId: string) {
  const encodedKey = Deno.env.get("BANK_TOKEN_ENCRYPTION_KEY") || "";
  const rawKey = fromB64(encodedKey);
  if (rawKey.length !== 32) throw new Error("Encryption key is not configured");
  const keyBuffer = new ArrayBuffer(32);
  new Uint8Array(keyBuffer).set(rawKey);
  const key = await crypto.subtle.importKey("raw", keyBuffer, "AES-GCM", false, ["encrypt"]);
  const nonceBuffer = new ArrayBuffer(12);
  const nonce = new Uint8Array(nonceBuffer);
  crypto.getRandomValues(nonce);
  const additionalData = encoder.encode(userId + ":" + PROVIDER + ":v1");
  const plaintext = encoder.encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonceBuffer, additionalData },
    key,
    plaintext
  );
  return { ciphertext: b64(new Uint8Array(ciphertext)), nonce: b64(nonce), keyVersion: 1 };
}
async function opaqueAccountRef(accountId: string, userId: string) {
  const rawKey = fromB64(Deno.env.get("BANK_TOKEN_ENCRYPTION_KEY") || "");
  if (rawKey.length !== 32) throw new Error("Encryption key is not configured");
  const keyBuffer = new ArrayBuffer(32);
  new Uint8Array(keyBuffer).set(rawKey);
  const masterKey = await crypto.subtle.importKey("raw", keyBuffer, "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256",
    salt: encoder.encode("OSETR:Monobank:account-ref:v1"),
    info: encoder.encode(userId + ":" + PROVIDER)
  }, masterKey, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(accountId));
  const hex = Array.from(new Uint8Array(signature).slice(0, 16))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
  return "acct_" + hex;
}

async function decryptPayload(ciphertext: string, nonceValue: string, keyVersion: number, userId: string) {
  if (keyVersion !== 1) throw new Error("Unsupported encryption key version");
  const rawKey = fromB64(Deno.env.get("BANK_TOKEN_ENCRYPTION_KEY") || "");
  if (rawKey.length !== 32) throw new Error("Encryption key is not configured");
  const keyBuffer = new ArrayBuffer(32);
  new Uint8Array(keyBuffer).set(rawKey);
  const key = await crypto.subtle.importKey("raw", keyBuffer, "AES-GCM", false, ["decrypt"]);
  const nonce = fromB64(nonceValue);
  if (nonce.length !== 12) throw new Error("Invalid encrypted payload nonce");
  const ciphertextBuffer = new ArrayBuffer(fromB64(ciphertext).length);
  const ciphertextBytes = fromB64(ciphertext);
  new Uint8Array(ciphertextBuffer).set(ciphertextBytes);
  const nonceBuffer = new ArrayBuffer(12);
  new Uint8Array(nonceBuffer).set(nonce);
  const additionalData = encoder.encode(userId + ":" + PROVIDER + ":v1");
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonceBuffer, additionalData },
    key,
    ciphertextBuffer
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}

function safeAccountSummary(accounts: unknown[]) {
  return accounts.filter((item: any) => item && typeof item.id === "string")
    .map((item: any, index: number) => ({
      // Stable HMAC-derived opaque reference: the bank's full account ID never leaves the server.
      ref: item.ref,
      currencyCode: Number(item.currencyCode) || null,
      type: typeof item.type === "string" ? item.type.slice(0, 40) : "",
      maskedPan: Array.isArray(item.maskedPan)
        ? item.maskedPan.filter((v: unknown) => typeof v === "string").map((v: string) => v.slice(0, 32)).slice(0, 4)
        : []
    }));
}
Deno.serve(async (req: Request) => {
  const configuredOrigin = Deno.env.get("APP_ORIGIN") || "";
  const requestOrigin = req.headers.get("origin") || "";
  if (!configuredOrigin || requestOrigin !== configuredOrigin) {
    return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(configuredOrigin) });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405, configuredOrigin);
  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return response({ error: "Authentication required" }, 401, configuredOrigin);
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return response({ error: "Secure bank service is not configured" }, 503, configuredOrigin);
  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(authorization.slice(7));
  const user = authData?.user;
  if (authError || !user) return response({ error: "Authentication required" }, 401, configuredOrigin);
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  let body: any;
  try { body = await req.json(); }
  catch { return response({ error: "Invalid request" }, 400, configuredOrigin); }
  const action = String(body?.action || "");
  if (action === "status") {
    const { data, error } = await admin.from("bank_provider_connections")
      .select("id, encrypted_payload, nonce, key_version, account_count, last_validated_at, created_at")
      .eq("user_id", user.id).eq("provider_id", PROVIDER).maybeSingle();
    if (error) return response({ error: "Could not read connection status" }, 500, configuredOrigin);
    if (!data) return response({ connected: false, provider: PROVIDER, connectionId: null, accountCount: 0, accounts: [], diagnostics: { authenticated: true, database: "ok", appOrigin: "ok", encryptionKey: encryptionKeyConfigured() ? "ok" : "missing" } }, 200, configuredOrigin);
    let payload: any;
    try {
      payload = await decryptPayload(data.encrypted_payload, data.nonce, data.key_version, user.id);
    } catch {
      return response({ error: "Could not decrypt the stored bank connection; reconnect securely" }, 503, configuredOrigin);
    }
    return response({
      connected: true, provider: PROVIDER, connectionId: data.id,
      accountCount: data.account_count || 0, lastValidatedAt: data.last_validated_at || null,
      accounts: safeAccountSummary(Array.isArray(payload?.accounts) ? payload.accounts : []),
      diagnostics: { authenticated: true, database: "ok", appOrigin: "ok", encryptionKey: encryptionKeyConfigured() ? "ok" : "missing" }
    }, 200, configuredOrigin);
  }
  if (action === "disconnect") {
    const { error } = await admin.from("bank_provider_connections")
      .delete().eq("user_id", user.id).eq("provider_id", PROVIDER);
    if (error) return response({ error: "Could not remove bank connection" }, 500, configuredOrigin);
    return response({ connected: false, provider: PROVIDER }, 200, configuredOrigin);
  }
  if (action === "sync") {
    const accountRef = typeof body?.accountRef === "string" ? body.accountRef : "";
    const from = Number(body?.from);
    const to = Number(body?.to);
    try { validateStatementWindow(from, to); }
    catch { return response({ error: "Invalid statement date range; maximum window is 31 days plus one hour" }, 400, configuredOrigin); }
    if (!accountRef || accountRef.length > 160) return response({ error: "Select a valid bank account" }, 400, configuredOrigin);
    const { data: connection, error: connectionError } = await admin.from("bank_provider_connections")
      .select("encrypted_payload, nonce, key_version")
      .eq("user_id", user.id).eq("provider_id", PROVIDER).maybeSingle();
    if (connectionError) return response({ error: "Could not read secure bank connection" }, 500, configuredOrigin);
    if (!connection) return response({ error: "Monobank is not connected" }, 404, configuredOrigin);
    let payload: any;
    try {
      payload = await decryptPayload(connection.encrypted_payload, connection.nonce, connection.key_version, user.id);
    } catch {
      return response({ error: "Could not decrypt the stored bank connection; reconnect securely" }, 503, configuredOrigin);
    }
    const account = Array.isArray(payload?.accounts)
      ? payload.accounts.find((item: any) => item?.ref === accountRef) : null;
    const token = typeof payload?.token === "string" ? payload.token : "";
    if (!account || !token) return response({ error: "The selected bank account is not available" }, 404, configuredOrigin);
    const { data: slot, error: slotError } = await admin.rpc("claim_monobank_statement_slot", { p_user_id: user.id });
    if (slotError) return response({ error: "Could not reserve the bank API request slot" }, 500, configuredOrigin);
    if (slot !== true) return response({ error: "Monobank allows one statement request per token every 60 seconds" }, 429, configuredOrigin);
    let statementResponse: Response;
    try {
      const url = "https://api.monobank.ua/personal/statement/" +
        encodeURIComponent(account.id) + "/" + String(from) + "/" + String(to);
      statementResponse = await fetch(url, {
        method: "GET", headers: { "X-Token": token }, signal: AbortSignal.timeout(15000)
      });
    } catch { return response({ error: "Bank service is temporarily unavailable" }, 502, configuredOrigin); }
    if (statementResponse.status === 429) return response({ error: "Monobank API rate limit reached; wait before retrying" }, 429, configuredOrigin);
    if (!statementResponse.ok) return response({ error: "Monobank rejected the statement request" }, 502, configuredOrigin);
    let items: any;
    try { items = await statementResponse.json(); }
    catch { return response({ error: "Monobank returned an invalid statement response" }, 502, configuredOrigin); }
    if (!Array.isArray(items) || items.length > 500) return response({ error: "Monobank statement response is invalid" }, 502, configuredOrigin);
    let transactions;
    try {
      transactions = normalizeStatementRows(items, account)
        .map((item: any) => ({ ...item, externalAccountId: accountRef }));
    }
    catch { return response({ error: "Statement contains unsupported currency or invalid transaction data" }, 422, configuredOrigin); }
    const earliest = items.length ? Math.min(...items.map((item: any) => Number(item.time)).filter(Number.isSafeInteger)) : null;
    const nextTo = items.length === 500 && earliest !== null && Number.isSafeInteger(earliest) && earliest - 1 > from
      ? earliest - 1 : null;
    return response({
      provider: PROVIDER, accountRef, requestedFrom: from, requestedTo: to,
      transactions, truncated: nextTo !== null, nextTo
    }, 200, configuredOrigin);
  }
  if (action !== "connect") return response({ error: "Unsupported action" }, 400, configuredOrigin);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (token.length < 20 || token.length > 2048) return response({ error: "Invalid API token format" }, 400, configuredOrigin);
  let bankResponse: Response;
  try {
    bankResponse = await fetch(API_URL, {
      method: "GET", headers: { "X-Token": token }, signal: AbortSignal.timeout(12000)
    });
  } catch { return response({ error: "Bank service is temporarily unavailable" }, 502, configuredOrigin); }
  if (bankResponse.status === 429) return response({ error: "Bank API rate limit reached; try again later" }, 429, configuredOrigin);
  if (!bankResponse.ok) return response({ error: "Bank rejected the token or the API request" }, 400, configuredOrigin);
  let bankData: any;
  try { bankData = await bankResponse.json(); }
  catch { return response({ error: "Bank returned an invalid response" }, 502, configuredOrigin); }
  if (!Array.isArray(bankData?.accounts) || bankData.accounts.length > 100) {
    return response({ error: "Bank account response is invalid" }, 502, configuredOrigin);
  }
  const accounts = bankData.accounts.filter((item: any) =>
    item && typeof item.id === "string" && item.id.length > 0 && Number.isInteger(Number(item.currencyCode))
  );
  if (!accounts.length) return response({ error: "No usable bank accounts were returned" }, 422, configuredOrigin);
  let storedAccounts: any[];
  try {
    storedAccounts = await Promise.all(accounts.map(async (item: any) => ({
      id: item.id, ref: await opaqueAccountRef(item.id, user.id), currencyCode: Number(item.currencyCode),
      type: typeof item.type === "string" ? item.type : "",
      maskedPan: Array.isArray(item.maskedPan) ? item.maskedPan : []
    })));
  } catch {
    return response({ error: "Could not create secure bank account references" }, 503, configuredOrigin);
  }
  let encrypted;
  try {
    encrypted = await encryptPayload({
      token,
      clientId: typeof bankData.clientId === "string" ? bankData.clientId : "",
      accounts: storedAccounts
    }, user.id);
  } catch { return response({ error: "Server-side token encryption is not configured" }, 503, configuredOrigin); }
  const now = new Date().toISOString();
  const { data: saved, error: saveError } = await admin.from("bank_provider_connections")
    .upsert({
      user_id: user.id, provider_id: PROVIDER,
      encrypted_payload: encrypted.ciphertext, nonce: encrypted.nonce,
      key_version: encrypted.keyVersion, account_count: accounts.length,
      last_validated_at: now, updated_at: now
    }, { onConflict: "user_id,provider_id" })
    .select("id, account_count, last_validated_at").single();
  if (saveError || !saved) return response({ error: "Could not securely save bank connection" }, 500, configuredOrigin);
  return response({
    connected: true, provider: PROVIDER, connectionId: saved.id,
    accountCount: saved.account_count, lastValidatedAt: saved.last_validated_at,
    accounts: safeAccountSummary(storedAccounts)
  }, 200, configuredOrigin);
});
