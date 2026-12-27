const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('__onyx_test_initialized')) { localStorage.clear(); sessionStorage.setItem('__onyx_test_initialized', '1'); } });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
});

test('loads the app without uncaught JavaScript errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('nav[aria-label="Головна навігація"] button')).toHaveCount(5);
  await expect(page.locator('#bhome')).toContainText('Огляд');
  await expect(page.locator('#bmoney')).toContainText('Гроші');
  await expect(page.locator('#bassets')).toContainText('Капітал');
  await expect(page.locator('#bplan')).toContainText('План');
  await expect(page.locator('#bmore')).toContainText('Ще');
  expect(errors).toEqual([]);
});

test('switches Basic, Advanced and PRO without losing the selected mode', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmore').click();
  const mode = page.locator('#interfaceMode');
  await expect(mode).toHaveValue('basic');
  await expect(page.locator('[data-mode-min="advanced"]').first()).toHaveClass(/mode-hidden/);

  await mode.selectOption('advanced');
  await expect(page.locator('[data-mode-min="advanced"]').first()).not.toHaveClass(/mode-hidden/);
  await page.locator('#bmoney').click();
  await expect(page.locator('#sectionNav')).toContainText('Аналітика');

  await page.locator('#bmore').click();
  await mode.selectOption('pro');
  await expect(page.locator('[data-mode-min="pro"]').first()).not.toHaveClass(/mode-hidden/);
  await page.reload();
  await page.locator('#bmore').click();
  await expect(page.locator('#interfaceMode')).toHaveValue('pro');

  await page.locator('#interfaceMode').selectOption('basic');
  await expect(page.locator('[data-mode-min="advanced"]').first()).toHaveClass(/mode-hidden/);
  await page.locator('#bmoney').click();
  await expect(page.locator('#sectionNav')).not.toContainText('Аналітика');
});

test('main navigation opens the correct top-level sections', async ({ page }) => {
  await page.goto('/');
  const cases = [
    ['#bmoney', '#accounts'],
    ['#bassets', '#assets'],
    ['#bplan', '#flow'],
    ['#bmore', '#chat'],
    ['#bhome', '#home']
  ];
  for (const [button, screen] of cases) {
    await page.locator(button).click();
    await expect(page.locator(screen)).toBeVisible();
  }
});

test('mobile layout keeps all five primary navigation controls available', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile viewport project only');
  await page.goto('/');
  for (const id of ['bhome', 'bmoney', 'bassets', 'bplan', 'bmore']) {
    await expect(page.locator('#' + id)).toBeVisible();
  }
  await page.locator('#bmore').click();
  await expect(page.locator('#interfaceMode')).toBeVisible();
});

test('creates an expense and finds it in the transaction history', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();

  await expect(page.locator('#operationForm')).toBeVisible();
  await page.locator('#kind').selectOption('expense');
  await expect(page.locator('#operationAccount option')).not.toHaveCount(0);
  await page.locator('#operationAccount').selectOption({ index: 0 });
  await page.locator('#amount').fill('123.45');
  await page.locator('#categoryPreset').selectOption('Продукти та супермаркет');
  await page.locator('#operationForm button[type="submit"]').click();

  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await expect(page.locator('#history').last()).toBeVisible();
  await page.locator('#historySearch').fill('123.45');
  await expect(page.locator('#historyCount')).toContainText('1');
  await expect(page.locator('#allHistory')).toContainText('Продукти та супермаркет');
  await expect(page.locator('#allHistory')).toContainText('123,45');
});

test('creates an additional account and keeps it after reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();

  await page.locator('#newAccountName').fill('ONYX E2E Test Account');
  await page.locator('#newAccountType').selectOption({ label: 'Заощадження' });
  await page.locator('#newAccountCurrency').selectOption('UAH');
  await page.locator('#newAccountBalance').fill('2500');
  await page.locator('#accountForm button[type="submit"]').click();

  await expect(page.locator('#accounts')).toContainText('ONYX E2E Test Account');
  await page.reload();
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await expect(page.locator('#accounts')).toContainText('ONYX E2E Test Account');
});
