import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

(() => {
  "use strict";
  const SUPABASE_URL = "https://xrsgvgyrepdkbdovvecx.supabase.co";
  const SUPABASE_KEY = "sb_publishable_WBQ2a35Aw_Lc-pe4G0f5UA_w5XgLkn6";
  const FUNCTION_NAME = "monobank-connection";
  const client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const $ = (id) => document.getElementById(id);
  const ui = {
    authPanel: $("monoAuthPanel"), signedPanel: $("monoSignedPanel"),
    authMessage: $("monoAuthMessage"), systemMessage: $("monoSystemMessage"),
    email: $("monoEmail"), sendLink: $("monoSendLink"), userEmail: $("monoUserEmail"),
    signOut: $("monoSignOut"), token: $("monoToken"), connect: $("monoConnect"),
    connectionPanel: $("monoConnectionPanel"), connectedPanel: $("monoConnectedPanel"),
    connectedLabel: $("monoConnectedLabel"), account: $("monoAccount"),
    from: $("monoFrom"), to: $("monoTo"), sync: $("monoSync"),
    disconnect: $("monoDisconnect"), statement: $("monoStatement")
  };
  if (Object.values(ui).some((node) => !node)) return;
  const setMessage = (node, message, error = false) => {
    node.textContent = message;
    node.style.color = error ? "#D99AA0" : "";
  };
  const busy = (button, value, label) => {
    button.disabled = value;
    if (value) { button.dataset.label = button.textContent; button.textContent = label; }
    else if (button.dataset.label) { button.textContent = button.dataset.label; delete button.dataset.label; }
  };
  const call = async (action, extra = {}) => {
    const { data, error } = await client.functions.invoke(FUNCTION_NAME, { body: { action, ...extra } });
    if (error) {
      const detail = data?.error || error.message || "Помилка захищеного банківського сервісу.";
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  };
  let accounts = [];
  function showConnected(connected) {
    ui.connectionPanel.classList.toggle("hidden", connected);
    ui.connectedPanel.classList.toggle("hidden", !connected);
  }
  function renderAccounts() {
    ui.account.replaceChildren();
    for (const account of accounts) {
      const option = document.createElement("option");
      option.value = account.accountRef;
      const currency = ({980:"UAH",840:"USD",978:"EUR",985:"PLN",826:"GBP",392:"JPY",414:"KWD"})[Number(account.currencyCode)] || "Валюта";
      const pan = Array.isArray(account.maskedPan) && account.maskedPan.length ? " · "+account.maskedPan.join(" / ") : "";
      option.textContent = currency+" · "+(account.type || "Рахунок")+pan;
      ui.account.append(option);
    }
  }
  async function refreshStatus() {
    const status = await call("status");
    if (!status.connected) { accounts = []; showConnected(false); return; }
    // Account references are deliberately opaque and returned only to this signed-in user.
    accounts = Array.isArray(status.accounts) ? status.accounts : [];
    if (!accounts.length) {
      setMessage(ui.systemMessage, "З’єднання збережене, але список рахунків недоступний. Перепідключи monobank.");
      showConnected(false);
      return;
    }
    renderAccounts();
    ui.connectedLabel.textContent = "monobank підключено · рахунків: "+accounts.length;
    showConnected(true);
  }
  async function renderSession(session) {
    const signedIn = !!session?.user;
    ui.authPanel.classList.toggle("hidden", signedIn);
    ui.signedPanel.classList.toggle("hidden", !signedIn);
    if (!signedIn) { accounts = []; showConnected(false); return; }
    ui.userEmail.textContent = session.user.email || "Активний сеанс";
    try { await refreshStatus(); }
    catch (error) { setMessage(ui.systemMessage, error.message, true); }
  }
  ui.sendLink.addEventListener("click", async () => {
    const email = ui.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage(ui.authMessage, "Вкажи коректну електронну адресу.", true); return;
    }
    busy(ui.sendLink, true, "Надсилаємо…");
    try {
      const redirectTo = location.origin + location.pathname;
      const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
      if (error) throw error;
      setMessage(ui.authMessage, "Посилання для входу надіслано. Відкрий лист на цьому пристрої й перейди за посиланням.");
    } catch (error) { setMessage(ui.authMessage, error.message || "Не вдалося надіслати лист.", true); }
    finally { busy(ui.sendLink, false); }
  });
  ui.signOut.addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) setMessage(ui.systemMessage, error.message, true);
  });
  ui.connect.addEventListener("click", async () => {
    const token = ui.token.value.trim();
    if (token.length < 20) { setMessage(ui.systemMessage, "Встав чинний особистий API-токен monobank.", true); return; }
    busy(ui.connect, true, "Перевіряємо токен…");
    ui.token.value = "";
    try {
      const result = await call("connect", { token });
      accounts = Array.isArray(result.accounts) ? result.accounts : [];
      renderAccounts();
      ui.connectedLabel.textContent = "monobank підключено · рахунків: "+accounts.length;
      showConnected(true);
      setMessage(ui.systemMessage, "Підключення захищене. Токен зашифровано на сервері; у браузері він не зберігається.");
    } catch (error) { setMessage(ui.systemMessage, error.message, true); }
    finally { busy(ui.connect, false); }
  });
  ui.disconnect.addEventListener("click", async () => {
    if (!confirm("Від’єднати monobank від OSETR? Історія операцій у твоєму обліку не видаляється.")) return;
    busy(ui.disconnect, true, "Від’єднуємо…");
    try {
      await call("disconnect");
      accounts = []; ui.statement.textContent = "Підключення видалено. Імпортовані раніше операції OSETR не змінено.";
      showConnected(false); setMessage(ui.systemMessage, "monobank від’єднано.");
    } catch (error) { setMessage(ui.systemMessage, error.message, true); }
    finally { busy(ui.disconnect, false); }
  });
  ui.sync.addEventListener("click", async () => {
    const accountRef = ui.account.value;
    const fromDate = ui.from.value, toDate = ui.to.value;
    if (!accountRef || !fromDate || !toDate || fromDate > toDate) {
      setMessage(ui.statement, "Обери рахунок і коректний період виписки.", true); return;
    }
    const from = Math.floor(new Date(fromDate+"T00:00:00").getTime()/1000);
    const to = Math.floor(new Date(toDate+"T23:59:59").getTime()/1000);
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to-from > 31*86400+3600) {
      setMessage(ui.statement, "Максимальний період одного запиту — 31 день.", true); return;
    }
    busy(ui.sync, true, "Завантажуємо…");
    try {
      const result = await call("sync", { accountRef, from, to });
      const rows = Array.isArray(result.transactions) ? result.transactions : [];
      const wrap = document.createElement("div");
      const title = document.createElement("p");
      title.textContent = "Отримано операцій: "+rows.length+(result.truncated ? ". Виписка обрізана — запитуй попередній період окремо." : ".");
      wrap.append(title);
      const list = document.createElement("div");
      for (const row of rows) {
        const line = document.createElement("div"); line.className = "line";
        const detail = document.createElement("span"); detail.className = "detail";
        const desc = document.createElement("strong"); desc.textContent = row.description || "Операція";
        const meta = document.createElement("small"); meta.textContent = " · "+new Date(row.bookingDate || row.valueDate).toLocaleString("uk-UA")+" · "+(row.status === "pending" ? "Очікує" : "Проведено");
        detail.append(desc, meta);
        const amount = document.createElement("strong");
        amount.textContent = (Number(row.amountMinor)/Math.pow(10,Number(row.currencyExponent))).toLocaleString("uk-UA",{minimumFractionDigits:2,maximumFractionDigits:4})+" "+row.currency;
        amount.style.color = Number(row.amountMinor)<0 ? "#D99AA0" : "#8FE0AE";
        line.append(detail, amount); list.append(line);
      }
      wrap.append(list);
      ui.statement.replaceChildren(wrap);
      const note = document.createElement("p"); note.className = "hint";
      note.textContent = "Це лише попередній перегляд. Жодна операція ще не записана в облік OSETR.";
      ui.statement.append(note);
      if (result.truncated) setMessage(ui.systemMessage, "Monobank повернув граничну кількість рядків. Для повної виписки потрібні окремі запити меншими часовими відрізками.");
    } catch (error) { setMessage(ui.statement, error.message, true); }
    finally { busy(ui.sync, false); }
  });
  const today = new Date(), earlier = new Date(today.getTime()-6*86400000);
  const localDate = (date) => [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  ui.from.value = localDate(earlier); ui.to.value = localDate(today);
  client.auth.onAuthStateChange((_event, session) => { void renderSession(session); });
  client.auth.getSession().then(({ data, error }) => {
    if (error) setMessage(ui.systemMessage, error.message, true);
    return renderSession(data?.session);
  }).catch((error) => setMessage(ui.systemMessage, error.message, true));
})();
