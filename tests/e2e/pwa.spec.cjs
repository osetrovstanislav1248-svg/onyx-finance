const { test, expect } = require('@playwright/test');

test('opens ONYX offline after the first successful online visit', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();

  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are not supported');
    await navigator.serviceWorker.ready;
  });
  await page.reload();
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
