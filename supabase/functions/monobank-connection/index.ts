import { createClient } from "npm:@supabase/supabase-js@2.49.1";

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
function safeAccountSummary(accounts: unknown[]) {
  return accounts.filter((item: any) => item && typeof item.id === "string")
    .map((item: any) => ({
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
      .select("id, account_count, last_validated_at, created_at")
      .eq("user_id", user.id).eq("provider_id", PROVIDER).maybeSingle();
    if (error) return response({ error: "Could not read connection status" }, 500, configuredOrigin);
    return response({
      connected: !!data, provider: PROVIDER, connectionId: data?.id || null,
      accountCount: data?.account_count || 0, lastValidatedAt: data?.last_validated_at || null
    }, 200, configuredOrigin);
  }
  if (action === "disconnect") {
    const { error } = await admin.from("bank_provider_connections")
      .delete().eq("user_id", user.id).eq("provider_id", PROVIDER);
    if (error) return response({ error: "Could not remove bank connection" }, 500, configuredOrigin);
    return response({ connected: false, provider: PROVIDER }, 200, configuredOrigin);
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
  let encrypted;
  try {
    encrypted = await encryptPayload({
      token,
      clientId: typeof bankData.clientId === "string" ? bankData.clientId : "",
      accounts: accounts.map((item: any) => ({
        id: item.id, currencyCode: Number(item.currencyCode),
        type: typeof item.type === "string" ? item.type : "",
        maskedPan: Array.isArray(item.maskedPan) ? item.maskedPan : []
      }))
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
    accounts: safeAccountSummary(accounts)
  }, 200, configuredOrigin);
});
