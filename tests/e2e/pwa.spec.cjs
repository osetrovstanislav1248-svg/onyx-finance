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

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#bhome')).toContainText('Огляд');
  await expect(page.locator('#bmoney')).toContainText('Гроші');

  const stored = await page.evaluate(() => localStorage.getItem('fincontrol_v1'));
  expect(stored).not.toBeNull();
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
