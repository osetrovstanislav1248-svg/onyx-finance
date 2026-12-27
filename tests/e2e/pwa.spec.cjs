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


test('persists an offline snapshot and keeps a pending sync record in IndexedDB', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  await page.evaluate(async () => {
    await window.ONYXOfflineStore.open();
    await window.ONYXOfflineStore.persist({
      schemaVersion: 4,
      accounts: [{ id: 'offline-test', name: 'Offline test', opening: 123 }],
      ops: [{ id: 'offline-op', n: 12, kind: 'expense' }],
      assets: []
    });
  });
  const result = await page.evaluate(async () => {
    const snapshot = await window.ONYXOfflineStore.readLatest();
    const pending = await window.ONYXOfflineStore.listPending();
    return {
      accountId: snapshot.payload.accounts[0].id,
      operationId: snapshot.payload.ops[0].id,
      checksum: snapshot.checksum.value,
      pendingCount: pending.length,
      status: pending[0] && pending[0].status
    };
  });
  expect(result.accountId).toBe('offline-test');
  expect(result.operationId).toBe('offline-op');
  expect(result.checksum).toBeTruthy();
  expect(result.pendingCount).toBe(1);
  expect(result.status).toBe('pending');

  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  const offlineRead = await page.evaluate(async () => {
    const latest = await window.ONYXOfflineStore.readLatest();
    const pending = await window.ONYXOfflineStore.listPending();
    return { accountId: latest.payload.accounts[0].id, pendingCount: pending.length };
  });
  expect(offlineRead.accountId).toBe('offline-test');
  expect(offlineRead.pendingCount).toBe(1);
});
