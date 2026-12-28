const { test, expect } = require('@playwright/test');

test('opens ONYX offline after the first successful online visit', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();

  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are not supported');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect(page.locator('#bhome')).toBeVisible();

  const shellAudit = await page.evaluate(async () => {
    // Derive the required shell from the actual HTML instead of maintaining a
    // second hand-written asset list that can silently drift from index.html.
    const resources = [...document.querySelectorAll('script[src], link[href]')]
      .filter(element => element.tagName === 'SCRIPT' ||
        /^(manifest|icon|stylesheet)$/.test(element.rel || ''))
      .map(element => new URL(element.getAttribute('src') || element.getAttribute('href'), location.href))
      .filter(url => url.origin === location.origin)
      .map(url => url.pathname);
    const required = [...new Set([location.pathname, ...resources])];
    const cacheNames = (await caches.keys()).filter(name => name.startsWith('onyx-finance-'));
    const missing = [];
    for (const path of required) {
      if (!await caches.match(new URL(path, location.origin).href, { ignoreSearch: true })) missing.push(path);
    }
    return { cacheNames, required, missing, coreLoaded: Boolean(window.ONYXFinanceCore), storageLoaded: Boolean(window.ONYXOfflineStore) };
  });
  expect(shellAudit.cacheNames.length).toBeGreaterThan(0);
  expect(shellAudit.missing).toEqual([]);
  expect(shellAudit.coreLoaded).toBe(true);
  expect(shellAudit.storageLoaded).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#bhome')).toContainText('Огляд');
  await expect(page.locator('#bmoney')).toContainText('Гроші');

  const stored = await page.evaluate(() => localStorage.getItem('fincontrol_v1'));
  expect(stored).not.toBeNull();
});


test('creates and reloads a real transaction while fully offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  // The shell must be installed before taking the browser offline.
  await context.setOffline(true);
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await expect(page.locator('#operationForm')).toBeVisible();
  await page.locator('#kind').selectOption('expense');
  await page.locator('#operationAccount').selectOption({ index: 0 });
  await page.locator('#amount').fill('246.80');
  await page.locator('#categoryPreset').selectOption('Продукти та супермаркет');
  await page.locator('#operationForm button[type="submit"]').click();
  // Confirm the real form committed before reload, independently of history search.
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return saved.ops?.some(op => Number(op.n) === 246.8 && op.c === 'Продукти та супермаркет');
  });

  await page.reload();
  await expect(page.locator('#home')).toBeVisible();
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await page.locator('#historySearch').fill('246.80');
  await expect(page.locator('#historyCount')).toContainText('1');
  await expect(page.locator('#allHistory')).toContainText('Продукти та супермаркет');
  await expect(page.locator('#allHistory')).toContainText('246,80');
});

test('finds both sides of a currency transfer while offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.evaluate(() => {
    ops.unshift({ id: 'offline-fx-search', type: 'transfer', from: accounts[0].id, to: accounts[1].id, amount: 4200, sourceAmount: 4200, destinationAmount: 100, sourceCurrency: 'UAH', destinationCurrency: 'USD', date: new Date().toISOString(), note: 'Обмін валют' });
    if (!save()) throw new Error('Could not save transfer');
  });
  await context.setOffline(true);
  await page.reload();
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  for (const query of ['4200', '100,00', 'USD', 'UAH']) {
    await page.locator('#historySearch').fill(query);
    await expect(page.locator('#historyCount')).toContainText('1');
    await expect(page.locator('#allHistory')).toContainText('Обмін валют');
  }
  await page.locator('#historySearch').fill('9999');
  await expect(page.locator('#historyCount')).toContainText('0');
});

test('persists real app changes offline and keeps a pending sync record in IndexedDB', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.evaluate(() => {
    ops.unshift({
      id: 'offline-op',
      n: 12,
      kind: 'expense',
      k: 'expense',
      c: 'Тест офлайн',
      accountId: accounts[0].id,
      currency: 'UAH',
      date: new Date().toISOString()
    });
    if (!save()) throw new Error('Synchronous local save failed');
  });
  await page.waitForFunction(async () => {
    const snapshot = await window.ONYXOfflineStore.readLatest();
    return Boolean(snapshot && snapshot.payload.ops.some(op => op.id === 'offline-op'));
  });
  const result = await page.evaluate(async () => {
    const snapshot = await window.ONYXOfflineStore.readLatest();
    const pending = await window.ONYXOfflineStore.listPending();
    return {
      operationId: snapshot.payload.ops.find(op => op.id === 'offline-op').id,
      checksum: snapshot.checksum.value,
      pendingCount: pending.length,
      status: pending[0] && pending[0].status
    };
  });
  expect(result.operationId).toBe('offline-op');
  expect(result.checksum).toBeTruthy();
  expect(result.pendingCount).toBe(1);
  expect(result.status).toBe('pending');

  await context.setOffline(true);
  await page.evaluate(() => {
    localStorage.removeItem('fincontrol_v1');
    localStorage.removeItem('fincontrol_v1_saved_at');
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await page.waitForFunction(() => {
    const stored = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return Array.isArray(stored.ops) && stored.ops.some(op => op.id === 'offline-op');
  });
  const offlineRead = await page.evaluate(async () => {
    const latest = await window.ONYXOfflineStore.readLatest();
    const pending = await window.ONYXOfflineStore.listPending();
    return {
      hasOperation: latest.payload.ops.some(op => op.id === 'offline-op'),
      restoredToLocalStorage: JSON.parse(localStorage.getItem('fincontrol_v1')).ops.some(op => op.id === 'offline-op'),
      pendingCount: pending.length
    };
  });
  expect(offlineRead.hasOperation).toBe(true);
  expect(offlineRead.restoredToLocalStorage).toBe(true);
  expect(offlineRead.pendingCount).toBe(1);
});


test('does not lose the newer pending revision when an older revision is acknowledged', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  const result = await page.evaluate(async () => {
    await window.ONYXOfflineStore.persist({ schemaVersion: 4, accounts: [], ops: [{ id: 'rev-a' }], assets: [] });
    const first = (await window.ONYXOfflineStore.listPending())[0];
    await window.ONYXOfflineStore.persist({ schemaVersion: 4, accounts: [], ops: [{ id: 'rev-b' }], assets: [] });
    const acknowledged = await window.ONYXOfflineStore.acknowledge(first.revision);
    const pending = await window.ONYXOfflineStore.listPending();
    const latest = await window.ONYXOfflineStore.readLatest();
    return {
      acknowledged,
      pendingRevision: pending[0] && pending[0].revision,
      latestOperation: latest.payload.ops[0].id
    };
  });
  expect(result.acknowledged).toBe(false);
  expect(result.pendingRevision).toBeTruthy();
  expect(result.latestOperation).toBe('rev-b');
});

test('keeps synchronous local saving available when IndexedDB is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: null });
  });
  await page.goto('/');
  await page.evaluate(() => {
    ops.unshift({ id: 'local-only-op', n: 5, kind: 'expense', k: 'expense', c: 'Local only', accountId: accounts[0].id, currency: 'UAH', date: new Date().toISOString() });
    if (!save()) throw new Error('localStorage save should remain available');
  });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('fincontrol_v1') || '{}'));
  expect(stored.ops.some(op => op.id === 'local-only-op')).toBe(true);
});


test('recovers app state from IndexedDB when localStorage writes exceed quota', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'fincontrol_v1' || key === 'fincontrol_v1_saved_at') {
        throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await page.evaluate(() => {
    ops.unshift({ id: 'idb-only-op', n: 77, kind: 'expense', k: 'expense', c: 'IDB only', accountId: accounts[0].id, currency: 'UAH', date: new Date().toISOString() });
    if (!save()) throw new Error('save should queue IndexedDB fallback');
  });
  await page.waitForFunction(async () => {
    const snapshot = await window.ONYXOfflineStore.readLatest();
    return Boolean(snapshot && snapshot.payload.ops.some(op => op.id === 'idb-only-op'));
  });
  const recovered = await page.evaluate(async () => {
    ops.length = 0;
    await initializeOfflineStorage();
    return {
      operationPresent: ops.some(op => op.id === 'idb-only-op'),
      localStorageUnavailable: localStorage.getItem('fincontrol_v1') === null,
      storageError: window.__onyxStorageError || null,
      status: $('storageStatus').textContent
    };
  });
  expect(recovered.operationPresent, recovered.storageError || recovered.status).toBe(true);
  expect(recovered.localStorageUnavailable).toBe(true);
});

test('rejects a corrupted IndexedDB snapshot while preserving the localStorage copy', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await page.evaluate(async () => {
    ops.unshift({ id: 'safe-local-op', n: 9, kind: 'expense', k: 'expense', c: 'Safe local', accountId: accounts[0].id, currency: 'UAH', date: new Date().toISOString() });
    if (!save()) throw new Error('local save failed');
    await window.ONYXOfflineStore.persist(currentData());
  });
  await page.waitForFunction(async () => {
    const snapshot = await window.ONYXOfflineStore.readLatest();
    return Boolean(snapshot && snapshot.payload.ops.some(op => op.id === 'safe-local-op'));
  });
  // Allow any previously queued compatibility save to settle before corruption.
  await page.waitForTimeout(100);
  await page.evaluate(async () => {
    const db = await window.ONYXOfflineStore.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readwrite');
      const store = tx.objectStore('state');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      const request = store.get('latest');
      request.onsuccess = () => {
        const record = request.result;
        record.payload.ops[0].n = 999999;
        store.put(record);
      };
      request.onerror = () => reject(request.error);
    });
  });
  await expect.poll(async () => page.evaluate(async () => {
    try { await window.ONYXOfflineStore.readLatest(); return false; }
    catch (error) { return /Контрольна сума/.test(error.message); }
  })).toBe(true);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await expect.poll(() => page.evaluate(() => ops.some(op => op.id === 'safe-local-op'))).toBe(true);
  const localCopy = await page.evaluate(() => JSON.parse(localStorage.getItem('fincontrol_v1')).ops.find(op => op.id === 'safe-local-op').n);
  expect(localCopy).toBe(9);
  const repairedMirror = await page.evaluate(async () => {
    const snapshot = await window.ONYXOfflineStore.readLatest();
    return snapshot.payload.ops.find(op => op.id === 'safe-local-op')?.n;
  });
  expect(repairedMirror).toBe(9);
});

test('recreates a missing outbox record when localStorage is newer than IndexedDB', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await page.evaluate(async () => {
    const latest = await window.ONYXOfflineStore.readLatest();
    const snapshot = JSON.parse(localStorage.getItem('fincontrol_v1'));
    snapshot.ops.unshift({ id: 'interrupted-local-op', n: 31, kind: 'expense', k: 'expense', c: 'Interrupted local write', accountId: snapshot.accounts[0].id, currency: 'UAH', date: new Date().toISOString() });
    localStorage.setItem('fincontrol_v1', JSON.stringify(snapshot));
    localStorage.setItem('fincontrol_v1_saved_at', String(latest.savedAt + 1000));
    const db = await window.ONYXOfflineStore.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('outbox', 'readwrite');
      tx.objectStore('outbox').delete('local-state');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await expect.poll(async () => page.evaluate(async () => {
    const latest = await window.ONYXOfflineStore.readLatest();
    const pending = await window.ONYXOfflineStore.listPending();
    return latest.payload.ops.some(op => op.id === 'interrupted-local-op') && pending.length === 1 && pending[0].status === 'pending';
  })).toBe(true);
});


test('clears a removed history account filter immediately while offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await page.evaluate(() => {
    accounts.push({ id: 'temporary-filter-account', name: 'Temporary filter', currency: 'UAH', opening: 0 });
    ops.unshift({ id: 'remaining-history-op', n: 12, kind: 'expense', k: 'expense', c: 'Remaining history', accountId: accounts[0].id, currency: 'UAH', date: new Date().toISOString() });
    if (!save()) throw new Error('Save failed');
    renderHistory();
  });
  await page.locator('#historyAccount').selectOption('temporary-filter-account');
  await expect(page.locator('#historyCount')).toContainText('0');
  await context.setOffline(true);
  await page.evaluate(() => {
    accounts = accounts.filter(a => a.id !== 'temporary-filter-account');
    if (!save()) throw new Error('Save failed');
    renderHistory();
  });
  await expect(page.locator('#historyAccount')).toHaveValue('all');
  await expect(page.locator('#allHistory')).toContainText('Remaining history');
  await page.reload();
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await expect(page.locator('#allHistory')).toContainText('Remaining history');
});


test('keeps offline transactions after closing and reopening the app page', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await context.setOffline(true);
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await page.locator('#kind').selectOption('income');
  await page.locator('#operationAccount').selectOption({ index: 0 });
  await page.locator('#amount').fill('1350.50');
  await page.locator('#categoryPreset').selectOption({ index: 0 });
  await page.locator('#operationForm button[type="submit"]').click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return saved.ops?.some(op => Number(op.n) === 1350.5);
  });

  await page.close();
  const reopened = await context.newPage();
  await reopened.goto('/');
  await expect(reopened.locator('#home')).toBeVisible();
  await reopened.locator('#bmoney').click();
  await reopened.getByRole('button', { name: 'Історія', exact: true }).click();
  await reopened.locator('#historySearch').fill('1350.50');
  await expect(reopened.locator('#historyCount')).toContainText('1');
  await expect(reopened.locator('#allHistory')).toContainText('Зарплата');
});


test('keeps the last FX and crypto market quotes after going offline and reloading', async ({ page, context }) => {
  const nbuRows = [
    { cc: 'USD', rate: 41.25, exchangedate: '28.12.2026' },
    { cc: 'EUR', rate: 43.10, exchangedate: '28.12.2026' },
    { cc: 'PLN', rate: 10.20, exchangedate: '28.12.2026' },
    { cc: 'GBP', rate: 52.40, exchangedate: '28.12.2026' }
  ];
  await page.route('https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(nbuRows) }));
  await page.route('https://data-api.binance.vision/api/v3/ticker/price?symbols=*', route => {
    const pairs = JSON.parse(new URL(route.request().url()).searchParams.get('symbols') || '[]');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pairs.map(symbol => ({ symbol, price: symbol === 'BTCUSDT' ? '70000' : '2500' }))) });
  });
  await page.route('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=*', route => {
    const pairs = JSON.parse(new URL(route.request().url()).searchParams.get('symbols') || '[]');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pairs.map(symbol => ({ symbol, lastPrice: symbol === 'BTCUSDT' ? '70000' : '2500', priceChangePercent: '2.5' }))) });
  });
  await page.route('https://pro-api.coinmarketcap.com/public-api/v1/global-metrics/quotes/latest?convert=USD', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { quote: { USD: { total_market_cap: 2500000000000, total_volume_24h: 85000000000 } }, btc_dominance: 56.7 } }) }));
  await page.route('https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ value: 62, value_classification: 'Greed' }] }) }));

  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await page.evaluate(() => {
    cryptoTransactions.push({
      id: 'offline-market-cache-btc', type: 'buy', symbol: 'BTC', name: 'Bitcoin',
      quantity: 0.1, priceUSD: 50000, feeUSD: 0, date: new Date().toISOString(), quoteCurrency: 'USD'
    });
    if (!save()) throw new Error('Could not seed the crypto portfolio for the offline quote test');
  });
  const refreshed = await page.evaluate(async () => ({
    fx: await refreshExchangeRates(true),
    portfolio: await refreshCryptoQuotes(true),
    watchlist: await refreshCryptoMarketQuotes(true),
    market: await refreshCryptoMarket(true)
  }));
  expect(refreshed).toEqual({ fx: true, portfolio: true, watchlist: true, market: true });

  const readCaches = () => page.evaluate(() => ({
    rates: JSON.parse(localStorage.getItem('fincontrol_v1') || '{}').settings,
    portfolio: JSON.parse(localStorage.getItem('fincontrol_v1') || '{}').cryptoQuotes,
    watchlist: JSON.parse(localStorage.getItem('fincontrol_crypto_watchlist_v1') || '{}'),
    market: JSON.parse(localStorage.getItem('fincontrol_crypto_market_v1') || '{}')
  }));
  const online = await readCaches();
  expect(online.rates.rateSource).toBe('nbu');
  expect(online.rates.ratesToUAH.USD).toBe(41.25);
  expect(online.portfolio.BTC.priceUSD).toBe(70000);
  expect(online.watchlist.data.BTC.price).toBe(70000);
  expect(online.market.data.marketCap).toBe(2500000000000);
  expect(online.market.data.fearGreed).toBe(62);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#home')).toBeVisible();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  const offline = await readCaches();
  expect(offline.rates.ratesToUAH.USD).toBe(41.25);
  expect(offline.portfolio.BTC.priceUSD).toBe(70000);
  expect(offline.watchlist.data.BTC.price).toBe(70000);
  expect(offline.market.data.marketCap).toBe(2500000000000);
  expect(offline.market.data.fearGreed).toBe(62);

  await page.locator('#bassets').click();
  await page.locator('#assetPanelCrypto > summary').click();
  await expect(page.locator('#cryptoQuoteStatus')).toContainText('Офлайн');
  await expect(page.locator('#cryptoHoldings')).toContainText('$7,000.00');
  await expect(page.locator('#cryptoMarketQuotesStatus')).toContainText('офлайн');
  await expect(page.locator('#cryptoMarketQuotes')).toContainText('BTC');
  await expect(page.locator('#cryptoMarketStatus')).toContainText('Офлайн');
  await expect(page.locator('#cryptoMarketCap')).toContainText('2.5T');

  await page.locator('#bmore').click();
  await page.getByRole('button', { name: /Налаштування та дані/ }).click();
  await expect(page.locator('#currencyMarketStatus')).toContainText('офлайн');
  await expect(page.locator('#currencyMarketRows')).toContainText('41,25');
});

test('saves itemized wealth goals with an automatically calculated total', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => typeof window.addWealthGoalItem === 'function' && typeof window.addWealthGoal === 'function');
  await page.locator('#wgCategory').selectOption('child');
  await page.locator('#wgName').fill('Підготовка до народження дитини');
  await page.locator('#wgSaved').fill('1000');
  await page.locator('#wgMonthly').fill('500');
  await page.locator('#wgItemName').fill('Пологовий будинок');
  await page.locator('#wgItemAmount').fill('6000');
  await page.getByRole('button', { name: '＋ Додати витрату до цілі' }).click();
  await page.locator('#wgItemName').fill('Дитяче ліжечко');
  await page.locator('#wgItemAmount').fill('4000');
  await page.getByRole('button', { name: '＋ Додати витрату до цілі' }).click();
  await expect(page.locator('#wgTarget')).toHaveValue('10000');
  await page.getByRole('button', { name: '＋ Додати ціль' }).click();
  await expect(page.locator('#wgStatus')).toContainText('збережено');
  const saved = await page.evaluate(() => settings.wealth.goals.find(goal => goal.name === 'Підготовка до народження дитини'));
  expect(saved.target).toBe(10000);
  expect(saved.items.map(item => [item.name, item.amount])).toEqual([
    ['Пологовий будинок', 6000],
    ['Дитяче ліжечко', 4000]
  ]);
  await page.reload();
  await page.waitForFunction(() => typeof wRender === 'function');
  const restored = await page.evaluate(() => settings.wealth.goals.find(goal => goal.name === 'Підготовка до народження дитини'));
  expect(restored.target).toBe(10000);
  expect(restored.items).toHaveLength(2);
  await expect(page.locator('#wgList')).toContainText('Пологовий будинок');
  await expect(page.locator('#wgList')).toContainText('Дитяче ліжечко');
});
