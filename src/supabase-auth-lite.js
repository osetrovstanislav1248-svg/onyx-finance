/* Minimal first-party Supabase Auth client for OSETR's static PWA.
 * Implements only the Auth methods used by monobank-client.js.
 * PKCE verifier stays in same-origin localStorage; bank tokens never do.
 */
const URL_BASE = "https://xrsgvgyrepdkbdovvecx.supabase.co";
const API_KEY = "sb_publishable_WBQ2a35Aw_Lc-pe4G0f5UA_w5XgLkn6";
const SESSION_KEY = "sb-xrsgvgyrepdkbdovvecx-auth-token";
const VERIFIER_KEY = SESSION_KEY + "-code-verifier";
const listeners = new Set();
let exchangePromise = null;

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function randomVerifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return base64url(bytes);
}
async function challengeFor(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}
function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function saveSession(session) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
  catch { throw new Error("Safari не дозволив зберегти сесію. Перевір налаштування приватності браузера."); }
}
function notify(event, session) {
  for (const callback of listeners) {
    try { callback(event, session); } catch (error) { console.error("OSETR auth listener:", error); }
  }
}
async function request(path, body, accessToken) {
  const response = await fetch(URL_BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": API_KEY,
      ...(accessToken ? { "Authorization": "Bearer " + accessToken } : {})
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "omit"
  });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || ("Помилка авторизації (" + response.status + ")."));
  return data;
}
async function exchangeCodeFromUrl() {
  const url = new URL(location.href);
  const code = url.searchParams.get("code");
  if (!code) return null;
  if (exchangePromise) return exchangePromise;
  exchangePromise = (async () => {
    const verifier = localStorage.getItem(VERIFIER_KEY);
    if (!verifier) throw new Error("Не знайдено ключ підтвердження входу. Надішли нове посилання з цього браузера.");
    const session = await request("/auth/v1/token?grant_type=pkce", { auth_code: code, code_verifier: verifier });
    localStorage.removeItem(VERIFIER_KEY);
    session.expires_at = session.expires_at || Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600);
    saveSession(session);
    url.searchParams.delete("code");
    url.searchParams.delete("type");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    notify("SIGNED_IN", session);
    return session;
  })();
  try { return await exchangePromise; }
  finally { exchangePromise = null; }
}
async function currentSession() {
  let session = await exchangeCodeFromUrl() || readSession();
  if (!session) return null;
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 60000 && session.refresh_token) {
    session = await request("/auth/v1/token?grant_type=refresh_token", { refresh_token: session.refresh_token });
    session.expires_at = session.expires_at || Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600);
    saveSession(session);
    notify("TOKEN_REFRESHED", session);
  }
  return session;
}
function createClient() {
  return {
    auth: {
      async signInWithOtp({ email, options = {} }) {
        const verifier = randomVerifier();
        const challenge = await challengeFor(verifier);
        localStorage.setItem(VERIFIER_KEY, verifier);
        try {
          await request("/auth/v1/otp?redirect_to=" + encodeURIComponent(options.emailRedirectTo || (location.origin + location.pathname + "?open=assets")), {
            email,
            create_user: true,
            code_challenge: challenge,
            code_challenge_method: "s256"
          });
          return { data: {}, error: null };
        } catch (error) {
          localStorage.removeItem(VERIFIER_KEY);
          return { data: {}, error };
        }
      },
      async getSession() {
        try { return { data: { session: await currentSession() }, error: null }; }
        catch (error) { return { data: { session: null }, error }; }
      },
      onAuthStateChange(callback) {
        listeners.add(callback);
        Promise.resolve().then(async () => {
          try { callback("INITIAL_SESSION", await currentSession()); }
          catch (error) { callback("INITIAL_SESSION", null); }
        });
        return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
      },
      async signOut() {
        const session = readSession();
        try {
          if (session?.access_token) await request("/auth/v1/logout", null, session.access_token);
        } finally {
          localStorage.removeItem(SESSION_KEY);
          localStorage.removeItem(VERIFIER_KEY);
          notify("SIGNED_OUT", null);
        }
        return { error: null };
      }
    }
  };
}
export { createClient };
