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

test('analytics shows a like-for-like comparison with the previous period', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmore').click();
  await page.locator('#interfaceMode').selectOption('advanced');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Аналітика' }).click();

  await expect(page.locator('#analytics')).toBeVisible();
  await expect(page.locator('#analyticsCompareIncome')).toBeVisible();
  await expect(page.locator('#analyticsCompareExpense')).toBeVisible();
  await expect(page.locator('#analyticsCompareNet')).toBeVisible();
  await expect(page.locator('#analyticsCompareNote')).toContainText('попередній');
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


test('loan entry form stays responsive while entering and saving a payable debt', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 390 : 1100, height: isMobile ? 844 : 900 });
  await page.goto('/');
  await page.locator('#bassets').click();
  const panel = page.locator('#assetPanelDebts');
  await expect(panel).toBeVisible();
  await panel.locator('summary').click();
  await expect(page.locator('#debtForm')).toBeVisible();

  await page.locator('#debtDirection').selectOption('payable');
  await page.locator('#debtParty').fill('ONYX Test Bank');
  await page.locator('#debtType').selectOption('credit');
  await page.locator('#debtTitle').fill('Споживча позика');
  await page.locator('#debtInterestRate').fill('18.5');
  await page.locator('#debtInterestBasis').selectOption('fixed');
  await page.locator('#debtTerms').fill('Щомісячний платіж до 10 числа');
  await page.locator('#debtAmount').fill('12500');
  await page.locator('#debtCurrency').selectOption('UAH');
  await page.locator('#debtDate').fill('2026-12-28');
  await page.locator('#debtDueDate').fill('2027-06-28');
  await page.locator('#debtNote').fill('Тестове введення без затримок');

  await expect(page.locator('#debtParty')).toHaveValue('ONYX Test Bank');
  await expect(page.locator('#debtAmount')).toHaveValue('12500');
  await expect(page.locator('#debtNote')).toHaveValue('Тестове введення без затримок');
  await page.locator('#debtForm button[type="submit"]').click();
  await expect(page.locator('#debtList')).toContainText('ONYX Test Bank');
  await expect(page.locator('#debtList')).toContainText('12 500');
  await expect(page.locator('#debtFormStatus')).toContainText('збережені');
  await page.reload();
  await page.locator('#bassets').click();
  const restoredPanel = page.locator('#assetPanelDebts');
  await restoredPanel.locator('summary').click();
  await expect(page.locator('#debtList')).toContainText('ONYX Test Bank');
  await expect(page.locator('#debtList')).toContainText('Кредит');
  await expect(page.locator('#debtList')).toContainText('18,5% річних');
  await expect(page.locator('#debtList')).toContainText('Щомісячний платіж до 10 числа');
  await page.locator('#debtList').getByRole('button', { name: 'Редагувати' }).click();
  await expect(page.locator('#debtType')).toHaveValue('credit');
  await expect(page.locator('#debtInterestRate')).toHaveValue('18.5');
  await expect(page.locator('#debtTerms')).toHaveValue('Щомісячний платіж до 10 числа');
});

test('adds income to an account opening balance and keeps the 8100 UAH total after reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();

  await page.locator('#newAccountName').fill('ONYX 8100 Balance Test');
  await page.locator('#newAccountType').selectOption({ label: 'Готівка' });
  await page.locator('#newAccountCurrency').selectOption('UAH');
  await page.locator('#newAccountBalance').fill('100');
  await page.locator('#accountForm button[type="submit"]').click();
  await expect(page.locator('#accountList')).toContainText('100 UAH');

  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await page.locator('#kind').selectOption('income');
  const accountId = await page.locator('#operationAccount option').filter({ hasText: 'ONYX 8100 Balance Test' }).getAttribute('value');
  await page.locator('#operationAccount').selectOption(accountId);
  await page.locator('#amount').fill('8000');
  await page.locator('#categoryPreset').selectOption('Зарплата');
  await page.locator('#operationForm button[type="submit"]').click();

  await expect(page.locator('#homeAccounts')).toContainText('8 100');
  await expect.poll(async () => (await page.locator('#balance').textContent()).replace(/\s/g, '')).toContain('8100');
  await page.reload();
  await expect(page.locator('#homeAccounts')).toContainText('8 100');
  await expect.poll(async () => (await page.locator('#balance').textContent()).replace(/\s/g, '')).toContain('8100');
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

test('keeps account form values when durable storage cannot confirm a save', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.localStorage, 'setItem', {
      configurable: true,
      value() { throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError'); }
    });
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: null });
    window.alert = () => {};
  });
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await page.locator('#newAccountName').fill('ONYX Unsaved Account');
  await page.locator('#newAccountBalance').fill('987.65');
  await page.locator('#accountForm button[type="submit"]').click();
  await expect(page.locator('#accountFormStatus')).toContainText('Не вдалося підтвердити збереження');
  await expect(page.locator('#newAccountName')).toHaveValue('ONYX Unsaved Account');
  await expect(page.locator('#newAccountBalance')).toHaveValue('987.65');
  await expect(page.locator('#accountList')).not.toContainText('ONYX Unsaved Account');
  await page.reload();
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await expect(page.locator('#accountList')).not.toContainText('ONYX Unsaved Account');
});

test('keeps an expense draft when neither local storage nor IndexedDB can verify it', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.localStorage, 'setItem', {
      configurable: true,
      value() { throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError'); }
    });
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: null });
    window.alert = () => {};
  });
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await page.locator('#kind').selectOption('expense');
  await page.locator('#operationAccount').selectOption({ index: 0 });
  await page.locator('#amount').fill('987.65');
  await page.locator('#categoryPreset').selectOption({ index: 0 });
  await page.locator('#operationForm button[type="submit"]').click();
  await expect(page.locator('#amount')).toHaveValue('987.65');
  await page.reload();
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await expect(page.locator('#allHistory')).not.toContainText('987.65');
});

test('keeps a transfer form when durable storage cannot confirm the transfer', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.localStorage, 'setItem', {
      configurable: true,
      value() { throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError'); }
    });
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: null });
    window.alert = () => {};
  });
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  const from = page.locator('#transferFrom');
  const to = page.locator('#transferTo');
  await expect(from.locator('option')).toHaveCount(2, { timeout: 5000 });
  await from.selectOption({ index: 0 });
  await to.selectOption({ index: 1 });
  await page.locator('#transferAmount').fill('987.65');
  await page.locator('#transferNote').fill('Transfer durability test');
  await page.locator('#transferForm button[type="submit"]').click();
  await expect(page.locator('#transferAmount')).toHaveValue('987.65');
  await expect(page.locator('#transferNote')).toHaveValue('Transfer durability test');
  await page.reload();
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await page.locator('#historyType').selectOption('transfer');
  await expect(page.locator('#allHistory')).not.toContainText('987.65');
});

test('creates a monthly category budget and displays its limit', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Бюджети' }).click();

  const month = await page.locator('#budgetMonth').inputValue();
  await page.locator('#budgetMonth').fill(month);
  await page.locator('#budgetCategory').fill('ONYX E2E Budget');
  await page.locator('#budgetLimit').fill('1800');
  await page.locator('#budgetCurrency').selectOption('UAH');
  await page.locator('#budgetForm button[type="submit"]').click();

  await expect(page.locator('#budgetCards')).toContainText('ONYX E2E Budget');
  await expect(page.locator('#budgetCards')).toContainText('1 800');
});

test('keeps budget fields when durable storage cannot confirm a save', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.localStorage, 'setItem', {
      configurable: true,
      value() { throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError'); }
    });
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: null });
    window.alert = () => {};
  });
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Бюджети' }).click();
  const month = await page.locator('#budgetMonth').inputValue();
  await page.locator('#budgetMonth').fill(month);
  await page.locator('#budgetCategory').fill('ONYX Unsaved Budget');
  await page.locator('#budgetLimit').fill('765.43');
  await page.locator('#budgetCurrency').selectOption('UAH');
  await page.locator('#budgetForm button[type="submit"]').click();
  await expect(page.locator('#budgetFormStatus')).toContainText('Не вдалося підтвердити збереження');
  await expect(page.locator('#budgetCategory')).toHaveValue('ONYX Unsaved Budget');
  await expect(page.locator('#budgetLimit')).toHaveValue('765.43');
  await expect(page.locator('#budgetCards')).not.toContainText('ONYX Unsaved Budget');
});

test('creates a debt record without changing account balances', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bassets').click();
  await page.locator('#assetPanelDebts summary').click();

  const today = await page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
  await page.locator('#debtDirection').selectOption('receivable');
  await page.locator('#debtParty').fill('ONYX E2E Test Borrower');
  await page.locator('#debtTitle').fill('Перевірка журналу боргів');
  await page.locator('#debtAmount').fill('3200');
  await page.locator('#debtCurrency').selectOption('UAH');
  await page.locator('#debtDate').fill(today);
  await page.locator('#debtForm button[type="submit"]').click();

  await expect(page.locator('#debtList')).toContainText('ONYX E2E Test Borrower');
  await expect(page.locator('#debtList')).toContainText('3 200');
});

test('creates a savings wish and keeps it after reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bplan').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Мої бажання' }).click();

  await page.locator('#wishlistTitle').fill('ONYX E2E Test Goal');
  await page.locator('#wishlistTarget').fill('12000');
  await page.locator('#wishlistCurrency').selectOption('UAH');
  await page.locator('#wishlistSaved').fill('1500');
  await page.locator('#wishlistForm button[type="submit"]').click();

  await expect(page.locator('#wishlistCards')).toContainText('ONYX E2E Test Goal');
  await expect(page.locator('#wishlistCards')).toContainText('12 000');
  await expect(page.locator('#wishlistCards')).toContainText('1 500');

  await page.reload();
  await page.locator('#bplan').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Мої бажання' }).click();
  await expect(page.locator('#wishlistCards')).toContainText('ONYX E2E Test Goal');
});

test('shows inflation-adjusted monthly savings and scenario forecasts for wealth goals', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => tab('wealth'));
  const targetDate = new Date();
  targetDate.setFullYear(targetDate.getFullYear() + 2);
  const date = targetDate.toISOString().slice(0, 10);
  await page.locator('#wgName').fill('ONYX Forecast Goal');
  await page.locator('#wgTarget').fill('120000');
  await page.locator('#wgSaved').fill('20000');
  await page.locator('#wgMonthly').fill('3000');
  await page.locator('#wgDate').fill(date);
  await page.locator('#wgList').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /Додати ціль/ }).click();
  const goal = page.locator('#wgList .life-goal-card').filter({ hasText: 'ONYX Forecast Goal' });
  await expect(goal).toContainText('ПЛАН ДОСЯГНЕННЯ');
  await expect(goal).toContainText('Потрібно відкладати');
  await expect(goal).toContainText('ТРИ СЦЕНАРІЇ ДОСЯГНЕННЯ');
  await expect(goal).toContainText('Обережний');
  await expect(goal).toContainText('Базовий');
  await expect(goal).toContainText('Оптимістичний');
});

test('tracks a linked financial goal automatically after an account expense', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();

  await page.locator('#newAccountName').fill('ONYX Goal Tracking Account');
  await page.locator('#newAccountType').selectOption({ label: 'Заощадження' });
  await page.locator('#newAccountCurrency').selectOption('UAH');
  await page.locator('#newAccountBalance').fill('5000');
  await page.locator('#accountForm button[type="submit"]').click();

  await page.locator('#financialGoalName').fill('ONYX Goal Tracking Test');
  await page.locator('#financialGoalTarget').fill('10000');
  await page.locator('#financialGoalCurrency').selectOption('UAH');
  const goalAccountId = await page.locator('#financialGoalAccount option').filter({ hasText: 'ONYX Goal Tracking Account' }).getAttribute('value');
  await page.locator('#financialGoalAccount').selectOption(goalAccountId);
  await page.locator('#financialGoalForm button[type="submit"]').click();

  const goal = page.locator('#financialGoalsList .life-goal-card').filter({ hasText: 'ONYX Goal Tracking Test' });
  await expect(goal).toContainText('50.0%');
  await expect(goal).toContainText('5 000');

  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await page.locator('#kind').selectOption('expense');
  const operationAccountId = await page.locator('#operationAccount option').filter({ hasText: 'ONYX Goal Tracking Account' }).getAttribute('value');
  await page.locator('#operationAccount').selectOption(operationAccountId);
  await page.locator('#amount').fill('1000');
  await page.locator('#categoryPreset').selectOption('Продукти та супермаркет');
  await page.locator('#operationForm button[type="submit"]').click();

  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await expect(goal).toContainText('40.0%');
  await expect(goal).toContainText('4 000');
  await page.reload();
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await expect(page.locator('#financialGoalsList')).toContainText('ONYX Goal Tracking Test');
  await expect(page.locator('#financialGoalsList')).toContainText('40.0%');
});

test('validates a backup before restore and restores saved financial goals', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXBackup && window.ONYXFinanceCore));
  const backup = await page.evaluate(async () => {
    const current = currentData();
    const account = current.accounts[0];
    const goal = {
      id: 'e2e-restored-goal',
      name: 'ONYX Restored Goal',
      target: 25000,
      currency: account.currency || 'UAH',
      accountId: account.id,
      initial: 0,
      date: '',
      note: 'Backup restore test',
      status: 'active',
      createdAt: new Date().toISOString()
    };
    const data = {
      ...current,
      settings: { ...(current.settings || {}), financialGoals: [goal] }
    };
    return window.ONYXBackup.create(data, new Date().toISOString());
  });

  await page.locator('#bmore').click();
  await page.getByRole('button', { name: /Налаштування та дані/ }).click();
  await expect(page.locator('#assets')).toBeVisible();
  await expect(page.locator('#assetPanelSettings')).toBeVisible();
  await page.locator('#backupFile').setInputFiles({
    name: 'onyx-e2e-restore.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await expect(page.locator('#backupPreview')).toContainText('контрольна сума SHA-256 збігається');
  await expect(page.locator('#restoreBackupButton')).toBeVisible();

  page.on('dialog', dialog => dialog.accept());
  page.on('download', download => download.cancel());
  await page.locator('#restoreBackupButton').click();

  await expect(page.locator('#backupPreview')).toContainText('Дані відновлено та перевірено');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await expect(page.locator('#financialGoalsList')).toContainText('ONYX Restored Goal');
  const persisted = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return (saved.settings?.financialGoals || []).some(goal => goal.id === 'e2e-restored-goal');
  });
  expect(persisted).toBe(true);
});

test('rejects a tampered backup without changing current financial data', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXBackup));
  const state = await page.evaluate(() => ({
    local: localStorage.getItem('fincontrol_v1'),
    savedAt: localStorage.getItem('fincontrol_v1_saved_at'),
    backup: null
  }));
  const backup = await page.evaluate(async () => {
    const payload = await window.ONYXBackup.create(currentData(), new Date().toISOString());
    payload.data.settings = { ...(payload.data.settings || {}), interfaceMode: 'pro' };
    return payload;
  });

  await page.locator('#bmore').click();
  await page.getByRole('button', { name: /Налаштування та дані/ }).click();
  await page.locator('#backupFile').setInputFiles({
    name: 'onyx-e2e-tampered.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });

  await expect(page.locator('#backupPreview')).toContainText('Контрольна сума SHA-256 не збігається');
  await expect(page.locator('#restoreBackupButton')).toBeHidden();
  const after = await page.evaluate(() => ({
    local: localStorage.getItem('fincontrol_v1'),
    savedAt: localStorage.getItem('fincontrol_v1_saved_at')
  }));
  expect(after).toEqual({ local: state.local, savedAt: state.savedAt });
});

test('does not begin backup restore when a durable rollback checkpoint cannot be written', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXBackup && window.ONYXFinanceCore));
  const before = await page.evaluate(() => ({
    local: localStorage.getItem('fincontrol_v1'),
    savedAt: localStorage.getItem('fincontrol_v1_saved_at')
  }));
  const backup = await page.evaluate(async () => {
    const data = currentData();
    data.settings = { ...(data.settings || {}), interfaceMode: 'pro' };
    return window.ONYXBackup.create(data, new Date().toISOString());
  });

  await page.locator('#bmore').click();
  await page.getByRole('button', { name: /Налаштування та дані/ }).click();
  await page.locator('#backupFile').setInputFiles({
    name: 'onyx-e2e-checkpoint-failure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await expect(page.locator('#restoreBackupButton')).toBeVisible();

  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      if (mode === 'readwrite') throw new Error('Simulated durable checkpoint failure');
      return original.call(this, stores, mode, options);
    };
  });
  page.on('dialog', dialog => dialog.accept());
  page.on('download', download => download.cancel());
  await page.locator('#restoreBackupButton').click();

  await expect(page.locator('#backupPreview')).toContainText('Відновлення скасовано');
  const after = await page.evaluate(() => ({
    local: localStorage.getItem('fincontrol_v1'),
    savedAt: localStorage.getItem('fincontrol_v1_saved_at')
  }));
  expect(after).toEqual(before);
});

test('protects an account that is linked to a financial goal from deletion', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();

  await page.locator('#newAccountName').fill('ONYX Protected Goal Account');
  await page.locator('#newAccountType').selectOption({ label: 'Заощадження' });
  await page.locator('#newAccountCurrency').selectOption('UAH');
  await page.locator('#newAccountBalance').fill('0');
  await page.locator('#accountForm button[type="submit"]').click();

  await page.locator('#financialGoalName').fill('ONYX Protected Goal');
  await page.locator('#financialGoalTarget').fill('5000');
  await page.locator('#financialGoalCurrency').selectOption('UAH');
  const accountId = await page.locator('#financialGoalAccount option').filter({ hasText: 'ONYX Protected Goal Account' }).getAttribute('value');
  await page.locator('#financialGoalAccount').selectOption(accountId);
  await page.locator('#financialGoalForm button[type="submit"]').click();

  const result = await page.evaluate(id => {
    let message = '';
    const originalAlert = window.alert;
    window.alert = value => { message = String(value); };
    deleteAccount(id);
    window.alert = originalAlert;
    return { exists: accounts.some(account => String(account.id) === String(id)), message };
  }, accountId);

  expect(result.exists).toBe(true);
  expect(result.message).toContain('фінансова ціль');
});


test('imports income and expense CSV rows with duplicate protection', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmore').click();
  await page.getByRole('button', { name: /Налаштування та дані/ }).click();
  await expect(page.locator('#assets')).toBeVisible();
  const csv = [
    'date;amount;type;category;description;currency',
    '27.12.2026;1500;income;Зарплата;Тестова зарплата;UAH',
    '26.12.2026;-250;expense;Продукти;Тестовий магазин;UAH',
    '25.12.2026;-85;expense;Кафе;"Кава; ранок\nіз друзями";UAH'
  ].join('\n');
  await page.locator('#moneonImportFile').setInputFiles({
    name: 'moneon-history.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv)
  });
  await expect(page.locator('#moneonImportPreview')).toContainText('розпізнано: 3');
  await expect(page.locator('#moneonImportConfirm')).toBeVisible();
  await page.locator('#moneonImportConfirm').click();
  await expect(page.locator('#moneonImportPreview')).toContainText('Імпорт завершено: 3 операцій');
  const imported = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return (saved.ops || []).filter(x => x.importSource === 'CSV').map(x => ({ kind: x.kind, n: x.n, c: x.c }));
  });
  expect(imported).toHaveLength(3);
  expect(imported.find(x => x.c === 'Кафе')).toBeTruthy();
  expect(imported.map(x => x.kind).sort()).toEqual(['expense', 'expense', 'income']);
  await page.locator('#moneonImportFile').setInputFiles({
    name: 'moneon-history-again.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv)
  });
  await expect(page.locator('#moneonImportPreview')).toContainText('нових: 0');
  await expect(page.locator('#moneonImportConfirm')).toBeHidden();
});

test('financial simulator models a what-if scenario without changing actual account balances', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmore').click();
  await page.locator('#interfaceMode').selectOption('advanced');
  await page.locator('#bplan').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Симулятор' }).click();
  await expect(page.locator('#simulator')).toBeVisible();
  await expect(page.locator('#simScenarios .sim-scenario')).toHaveCount(3);
  await expect(page.locator('#simScenarios')).toContainText('Дохід +10%');
  await expect(page.locator('#simScenarios')).toContainText('Витрати −10%');
  const before = await page.evaluate(() => totalBalance());
  await page.locator('#simCurrency').selectOption('UAH');
  await page.locator('#simCapital').fill('1000');
  await page.locator('#simIncome').fill('3000');
  await page.locator('#simExpense').fill('2500');
  await page.locator('#simReturn').fill('0');
  await page.locator('#simInflation').fill('0');
  await page.locator('#simYears').selectOption('1');
  await expect(page.locator('#simNominal')).toContainText('7 000');
  const after = await page.evaluate(() => totalBalance());
  expect(after).toBe(before);
});

test('simulator uses each wealth goal planned monthly contribution, not the full household surplus', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmore').click();
  await page.locator('#interfaceMode').selectOption('advanced');
  await page.evaluate(() => tab('wealth'));
  await page.locator('#wgName').fill('ONYX Simulator Goal A');
  await page.locator('#wgTarget').fill('10000');
  await page.locator('#wgSaved').fill('1000');
  await page.locator('#wgMonthly').fill('250');
  await page.getByRole('button', { name: /Додати ціль/ }).click();
  await page.locator('#wgName').fill('ONYX Simulator Goal B');
  await page.locator('#wgTarget').fill('20000');
  await page.locator('#wgSaved').fill('2000');
  await page.locator('#wgMonthly').fill('500');
  await page.getByRole('button', { name: /Додати ціль/ }).click();

  await page.locator('#bmore').click();
  await page.locator('#interfaceMode').selectOption('advanced');
  await page.locator('#bplan').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Симулятор' }).click();

  const goals = page.locator('#simGoals');
  await expect(goals).toContainText('ONYX Simulator Goal A');
  await expect(goals).toContainText('ONYX Simulator Goal B');
  await expect(goals).toContainText('Плановий внесок / міс.');
  const cards = goals.locator('.sim-goal');
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: 'ONYX Simulator Goal A' })).toContainText('250');
  await expect(cards.filter({ hasText: 'ONYX Simulator Goal B' })).toContainText('500');
});

test('financial health does not double-count assets linked to accounts', async ({ page }) => {
  await page.goto('/');
  const groups = await page.evaluate(() => {
    settings.financialHealth = {};
    accounts.push({ id: 'health-linked-account', name: 'Linked account', type: 'Банківський рахунок', currency: 'USD', opening: 1000 });
    assets.push(
      { id: 'health-linked-asset', name: 'Linked asset', assetType: 'deposit', currency: 'USD', value: 1000, linkedAccountId: 'health-linked-account' },
      { id: 'health-etf', name: 'ETF', assetType: 'etf', currency: 'USD', value: 2000 },
      { id: 'health-bond', name: 'Bond', assetType: 'bond', currency: 'USD', value: 1000 }
    );
    return healthData().groups;
  });
  expect(groups).toEqual([1000, 2000, 1000]);
});


test('recovers a newer verified IndexedDB snapshot when localStorage is stale', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore && window.ONYXFinanceCore));
  const marker = 'ONYX IndexedDB Recovery Test';
  await page.evaluate(async marker => {
    const snapshot = currentData();
    snapshot.settings = {
      ...(snapshot.settings || {}),
      financialGoals: [{
        id: 'e2e-idb-recovery-goal',
        name: marker,
        target: 12345,
        currency: 'UAH',
        initial: 0,
        status: 'active',
        createdAt: new Date().toISOString()
      }]
    };
    const future = Date.now() + 120000;
    await window.ONYXOfflineStore.persist(snapshot, { savedAt: future });
    localStorage.setItem('fincontrol_v1_saved_at', String(Date.now() - 120000));
  }, marker);

  await page.reload();
  await page.waitForFunction(marker => {
    try {
      const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
      return (saved.settings?.financialGoals || []).some(goal => goal.name === marker);
    } catch (error) {
      return false;
    }
  }, marker);

  const recovered = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return {
      goal: (saved.settings?.financialGoals || []).find(goal => goal.id === 'e2e-idb-recovery-goal')?.name,
      savedAt: Number(localStorage.getItem('fincontrol_v1_saved_at')) || 0
    };
  });
  expect(recovered.goal).toBe(marker);
  expect(recovered.savedAt).toBeGreaterThan(Date.now() - 30000);
});


test('repairs a corrupted IndexedDB mirror from a newer intact local snapshot', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.ONYXOfflineStore));
  const marker = 'ONYX Intact Local Recovery';
  await page.evaluate(async marker => {
    const snapshot = currentData();
    snapshot.settings = {
      ...(snapshot.settings || {}),
      financialGoals: [{
        id: 'e2e-local-recovery-goal',
        name: marker,
        target: 9876,
        currency: 'UAH',
        initial: 0,
        status: 'active',
        createdAt: new Date().toISOString()
      }]
    };
    const savedAt = Date.now() + 120000;
    localStorage.setItem('fincontrol_v1', JSON.stringify(snapshot));
    localStorage.setItem('fincontrol_v1_saved_at', String(savedAt));

    const db = await window.ONYXOfflineStore.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readwrite');
      const store = tx.objectStore('state');
      const request = store.get('latest');
      request.onsuccess = () => {
        const record = request.result;
        if (!record) {
          reject(new Error('Missing IndexedDB snapshot for corruption test'));
          return;
        }
        record.payload.settings = { ...(record.payload.settings || {}), interfaceMode: 'tampered' };
        record.savedAt = Date.now() - 120000;
        store.put(record);
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB corruption test aborted'));
    });
  }, marker);

  await page.reload();
  await page.waitForFunction(marker => {
    try {
      const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
      return (saved.settings?.financialGoals || []).some(goal => goal.name === marker);
    } catch (error) {
      return false;
    }
  }, marker);

  const result = await page.evaluate(async () => {
    const local = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    const mirror = await window.ONYXOfflineStore.readLatest();
    return {
      localGoal: (local.settings?.financialGoals || []).find(goal => goal.id === 'e2e-local-recovery-goal')?.name,
      mirrorGoal: (mirror.payload.settings?.financialGoals || []).find(goal => goal.id === 'e2e-local-recovery-goal')?.name,
      mirrorVerified: Boolean(mirror.checksum?.value)
    };
  });
  expect(result.localGoal).toBe(marker);
  expect(result.mirrorGoal).toBe(marker);
  expect(result.mirrorVerified).toBe(true);
});

test('budget screen displays monthly history even before any budget is created', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Бюджети' }).click();
  await expect(page.locator('#budgetHistory')).toContainText('Для цього періоду ще немає');
});


test('exports analytics summary and breakdown to CSV', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await page.locator('#kind').selectOption('expense');
  await page.locator('#operationAccount').selectOption({ index: 0 });
  await page.locator('#amount').fill('321.45');
  await page.locator('#categoryPreset').selectOption({ index: 0 });
  await page.locator('#operationForm button[type="submit"]').click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    return saved.ops?.some(op => Number(op.n) === 321.45 && (op.kind || op.k) === 'expense');
  });
  await page.evaluate(() => { settings.ratesToUSD = { ...settings.ratesToUSD, UAH: 1 / 41.25 }; save(); });
  await page.locator('#bmore').click();
  await page.locator('#interfaceMode').selectOption('advanced');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Аналітика' }).click();
  await page.locator('#analyticsPeriod').selectOption('all');
  await page.locator('#analyticsCurrency').selectOption('UAH');
  await expect(page.locator('#analytics')).toBeVisible();
  await expect(page.locator('#analyticsRange')).toContainText('1 врахованих операцій');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Експортувати аналітичний звіт CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^onyx-analytics-\d{4}-\d{2}-\d{2}\.csv$/);
});

test('exports the currently filtered transaction history to CSV', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Операція' }).click();
  await page.locator('#kind').selectOption('expense');
  await page.locator('#operationAccount').selectOption({ index: 0 });
  await page.locator('#amount').fill('456.78');
  await page.locator('#categoryPreset').selectOption({ index: 0 });
  await page.locator('#operationForm button[type="submit"]').click();

  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  await page.locator('#historySearch').fill('456.78');
  await expect(page.locator('#historyCount')).toContainText('1');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Експорт видимих операцій/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^onyx-transactions-\d{4}-\d{2}-\d{2}\.csv$/);
});

test('basic mode saves a bond without asking for a custom name', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bassets').click();
  await page.locator('#assetPanelManual summary').click();
  await expect(page.locator('#assetForm')).toBeVisible();
  await expect(page.locator('#aname')).toBeHidden();
  await expect(page.locator('#aname').locator('xpath=..')).toHaveClass(/mode-hidden/);
  await page.locator('#assetType').selectOption('bond');
  await page.locator('#acurrency').selectOption('UAH');
  await page.locator('#avalue').fill('10500');
  await page.locator('#ainvested').fill('10000');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetlist')).toContainText('Облігації');
});

test('bond investment entry remains visually stable while moving through every field on mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile viewport project only');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#bmore').click();
  await page.locator('#interfaceMode').selectOption('pro');
  await page.locator('#bassets').click();
  const manual = page.locator('#assetPanelManual');
  await manual.locator('summary').click();
  await expect(page.locator('#assetForm')).toBeVisible();
  const fields = [
    ['#aname', 'ОВДП тест'],
    ['#avalue', '10500'],
    ['#ainvested', '10000'],
    ['#aincome', '500'],
    ['#acosts', '0'],
    ['#aticker', 'UA4000000000'],
    ['#aunits', '10'],
    ['#abroker', 'Тестовий брокер'],
    ['#aurl', 'https://example.com'],
    ['#anotes', 'Тест стабільності форми']
  ];
  await page.locator('#assetType').selectOption('bond');
  await page.locator('#acurrency').selectOption('UAH');
  for (const [selector, value] of fields) {
    await page.locator(selector).fill(value);
    await expect(page.locator(selector)).toHaveValue(value);
    await expect(page.locator('html')).toHaveClass(/onyx-editing/);
  }
  const motion = await page.locator('main > div:not(.hidden)').first().evaluate(el => getComputedStyle(el).animationName);
  expect(motion).toBe('none');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetlist')).toContainText('ОВДП тест');
});


test('keyboard-open editing mode reduces UI effects and restores after blur', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Історія', exact: true }).click();
  const search = page.locator('#historySearch');
  await search.focus();
  await expect(page.locator('body')).toHaveClass(/onyx-input-active/);
  await search.blur();
  await expect(page.locator('body')).not.toHaveClass(/onyx-input-active/);
});


test('adds money directly from the selected account card and persists the new balance', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await page.locator('#newAccountName').fill('ONYX Direct Credit Test');
  await page.locator('#newAccountType').selectOption({ label: 'Готівка' });
  await page.locator('#newAccountCurrency').selectOption('UAH');
  await page.locator('#newAccountBalance').fill('100');
  await page.locator('#accountForm button[type="submit"]').click();
  const card = page.locator('#accountList .account-card').filter({ hasText: 'ONYX Direct Credit Test' });
  await card.getByRole('button', { name: /Додати надходження/ }).click();
  await page.locator('#accountIncomeAmount').fill('8000');
  await page.locator('#accountIncomeCategory').fill('Зарплата');
  await page.locator('#accountIncomeSubmit').click();
  await expect(page.locator('#accountIncomeStatus')).toContainText('Надходження збережено');
  await expect(card).toContainText('8 100');
  const stored = await page.evaluate(() => {
    const snapshot = JSON.parse(localStorage.getItem('fincontrol_v1') || '{}');
    const account = (snapshot.accounts || []).find(x => x.name === 'ONYX Direct Credit Test');
    const operation = (snapshot.ops || []).find(x => x.accountId === account?.id && x.n === 8000);
    return { kind: operation?.kind, amountMinor: operation?.amountMinor, accountId: operation?.accountId };
  });
  expect(stored.kind).toBe('income');
  expect(stored.amountMinor).toBe(800000);
  expect(stored.accountId).toBeTruthy();
  await page.reload();
  await page.locator('#bmoney').click();
  await page.locator('#sectionNav button').filter({ hasText: 'Рахунки' }).click();
  await expect(page.locator('#accountList .account-card').filter({ hasText: 'ONYX Direct Credit Test' })).toContainText('8 100');
});


test('zero-default amount fields clear on focus and restore zero when left blank', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bmoney').click();
  await page.getByRole('button', { name: 'Рахунки', exact: true }).click();
  const balance = page.locator('#newAccountBalance');
  const name = page.locator('#newAccountName');
  await expect(balance).toHaveValue('0');

  // Focusing and leaving without typing restores the default zero.
  await balance.focus();
  await expect(balance).toHaveValue('');
  await name.focus();
  await expect(balance).toHaveValue('0');

  // On the next focus, the first typed digits replace zero.
  await balance.focus();
  await expect(balance).toHaveValue('');
  await balance.pressSequentially('8100');
  await expect(balance).toHaveValue('8100');
  await name.focus();
  await expect(balance).toHaveValue('8100');
});
