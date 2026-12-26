/* ONYX Finance core: versioned, lossless migration and currency-safe primitives. */
(function (root) {
  'use strict';

  const SCHEMA_VERSION = 2;
  const DEFAULT_CURRENCY = 'UAH';
  const BASE_CURRENCY = 'USD';

  function toMinorUnits(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new TypeError('Amount must be a finite number');
    return Math.round((n + Number.EPSILON) * 100);
  }

  function fromMinorUnits(value) {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) throw new TypeError('Minor-unit amount must be a safe integer');
    return n / 100;
  }

  function normalizeCurrency(code) {
    const value = String(code || DEFAULT_CURRENCY).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(value)) throw new TypeError('Currency must be a 3-letter ISO code');
    return value;
  }

  function migrate(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const accounts = Array.isArray(source.accounts) ? source.accounts : [];
    const operations = Array.isArray(source.ops) ? source.ops : [];
    const assets = Array.isArray(source.assets) ? source.assets : [];

    const migratedAccounts = accounts.map((account) => {
      const currency = normalizeCurrency(account.currency || DEFAULT_CURRENCY);
      const opening = account.openingBalanceMinor != null
        ? Number(account.openingBalanceMinor)
        : toMinorUnits(account.openingBalance != null ? account.openingBalance : account.opening || 0);
      return {
        ...account,
        currency,
        openingBalanceMinor: Number.isSafeInteger(opening) ? opening : 0,
        openingBalance: account.opening != null ? account.opening : fromMinorUnits(Number.isSafeInteger(opening) ? opening : 0)
      };
    });

    const accountIds = new Set(migratedAccounts.map((account) => account.id));
    const fallbackAccountId = migratedAccounts[0] ? migratedAccounts[0].id : null;

    const migratedOperations = operations.map((operation) => {
      if (operation.type === 'transfer') {
        const currency = normalizeCurrency(operation.currency || DEFAULT_CURRENCY);
        const amountMinor = operation.amountMinor != null
          ? Number(operation.amountMinor)
          : toMinorUnits(operation.amount || operation.n || 0);
        return {
          ...operation,
          currency,
          sourceCurrency: normalizeCurrency(operation.sourceCurrency || currency),
          destinationCurrency: normalizeCurrency(operation.destinationCurrency || currency),
          sourceAmountMinor: Number.isSafeInteger(Number(operation.sourceAmountMinor))
            ? Number(operation.sourceAmountMinor) : amountMinor,
          destinationAmountMinor: Number.isSafeInteger(Number(operation.destinationAmountMinor))
            ? Number(operation.destinationAmountMinor) : amountMinor,
          amountMinor: Number.isSafeInteger(amountMinor) ? amountMinor : 0,
          rateToUSD: operation.rateToUSD ?? null,
          rateTimestamp: operation.rateTimestamp ?? null,
          rateSource: operation.rateSource ?? null
        };
      }

      const currency = normalizeCurrency(operation.currency || DEFAULT_CURRENCY);
      const amountMinor = operation.amountMinor != null
        ? Number(operation.amountMinor)
        : toMinorUnits(operation.n || 0);
      const accountId = operation.accountId || fallbackAccountId;
      return {
        ...operation,
        kind: operation.kind || operation.k || 'expense',
        accountId: accountIds.has(accountId) ? accountId : accountId,
        currency,
        amountMinor: Number.isSafeInteger(amountMinor) ? amountMinor : 0,
        rateToUSD: operation.rateToUSD ?? null,
        rateTimestamp: operation.rateTimestamp ?? null,
        rateSource: operation.rateSource ?? null
      };
    });

    const migratedAssets = assets.map((asset) => {
      const currency = normalizeCurrency(asset.currency || DEFAULT_CURRENCY);
      const valueMinor = asset.valueMinor != null
        ? Number(asset.valueMinor)
        : toMinorUnits(asset.value || 0);
      return {
        ...asset,
        currency,
        valueMinor: Number.isSafeInteger(valueMinor) ? valueMinor : 0,
        rateToUSD: asset.rateToUSD ?? null,
        rateTimestamp: asset.rateTimestamp ?? null,
        rateSource: asset.rateSource ?? null
      };
    });

    return {
      ...source,
      schemaVersion: SCHEMA_VERSION,
      settings: {
        ...(source.settings || {}),
        baseCurrency: BASE_CURRENCY,
        displayCurrencies: Array.isArray(source.settings && source.settings.displayCurrencies)
          ? source.settings.displayCurrencies : ['USD', 'UAH']
      },
      accounts: migratedAccounts,
      ops: migratedOperations,
      assets: migratedAssets,
      goal: source.goal || {}
    };
  }

  function createTransfer(input) {
    const data = input && typeof input === 'object' ? input : {};
    const sourceAmount = Number(data.sourceAmount);
    const destinationAmount = Number(data.destinationAmount);
    const sourceCurrency = normalizeCurrency(data.sourceCurrency);
    const destinationCurrency = normalizeCurrency(data.destinationCurrency);
    if (!Number.isFinite(sourceAmount) || sourceAmount <= 0 ||
        !Number.isFinite(destinationAmount) || destinationAmount <= 0) {
      throw new TypeError('Transfer amounts must be positive finite numbers');
    }
    if (sourceCurrency === destinationCurrency && sourceAmount !== destinationAmount) {
      throw new TypeError('Same-currency transfers must preserve the amount');
    }
    return {
      id: data.id || null,
      type: 'transfer',
      from: String(data.from || ''),
      to: String(data.to || ''),
      amount: sourceAmount,
      n: sourceAmount,
      sourceAmount,
      destinationAmount,
      currency: sourceCurrency,
      sourceCurrency,
      destinationCurrency,
      exchangeRate: destinationAmount / sourceAmount,
      sourceAmountMinor: toMinorUnits(sourceAmount),
      destinationAmountMinor: toMinorUnits(destinationAmount),
      note: String(data.note || ''),
      date: data.date || new Date().toISOString(),
      rateToUSD: null,
      rateTimestamp: null,
      rateSource: 'manual-exchange-confirmation'
    };
  }

  function validateBackup(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new TypeError('Backup must be a JSON object');
    }
    const payload = raw.app === 'ONYX Finance' && raw.data && typeof raw.data === 'object'
      ? raw.data : raw;
    if (!Array.isArray(payload.accounts) || !Array.isArray(payload.ops) ||
        !Array.isArray(payload.assets)) {
      throw new TypeError('Backup is missing required accounts, ops, or assets arrays');
    }
    if (payload.settings != null && (typeof payload.settings !== 'object' || Array.isArray(payload.settings))) {
      throw new TypeError('Backup settings must be an object');
    }
    if (payload.goal != null && (typeof payload.goal !== 'object' || Array.isArray(payload.goal))) {
      throw new TypeError('Backup goal must be an object');
    }
    return migrate(payload);
  }

  function buildRatesToUSD(rows) {
    if (!Array.isArray(rows)) throw new TypeError('NBU rates response must be an array');
    const rates = {};
    let rateDate = null;
    for (const row of rows) {
      const code = String(row && row.cc || '').toUpperCase();
      const rate = Number(row && row.rate);
      if (/^[A-Z]{3}$/.test(code) && Number.isFinite(rate) && rate > 0) {
        rates[code] = rate;
        if (row.exchangedate) rateDate = String(row.exchangedate);
      }
    }
    const usdInUAH = rates.USD;
    if (!Number.isFinite(usdInUAH) || usdInUAH <= 0) {
      throw new TypeError('NBU response does not contain a valid USD rate');
    }
    const ratesToUSD = { USD: 1, UAH: 1 / usdInUAH };
    for (const [code, rateInUAH] of Object.entries(rates)) {
      ratesToUSD[code] = rateInUAH / usdInUAH;
    }
    return { ratesToUSD, ratesToUAH: rates, rateDate };
  }

  function convertMinorUnits(amountMinor, rate) {
    const amount = Number(amountMinor);
    const fx = Number(rate);
    if (!Number.isSafeInteger(amount) || !Number.isFinite(fx) || fx <= 0) {
      throw new TypeError('A valid integer amount and positive FX rate are required');
    }
    return Math.round(amount * fx);
  }

  const api = Object.freeze({
    SCHEMA_VERSION,
    DEFAULT_CURRENCY,
    BASE_CURRENCY,
    toMinorUnits,
    fromMinorUnits,
    normalizeCurrency,
    migrate,
    createTransfer,
    convertMinorUnits,
    buildRatesToUSD
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ONYXFinanceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
