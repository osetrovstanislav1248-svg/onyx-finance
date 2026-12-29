/* ONYX Finance core: versioned, lossless migration and currency-safe primitives. */
(function (root) {
  'use strict';

  const SCHEMA_VERSION = 4;
  const DEFAULT_CURRENCY = 'UAH';
  const BASE_CURRENCY = 'USD';

  function toMinorUnits(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new TypeError('Amount must be a finite number');
    const scaled = n * 100;
    const rounded = Math.sign(scaled) * Math.round(Math.abs(scaled) + Number.EPSILON * Math.max(1, Math.abs(scaled)));
    if (!Number.isSafeInteger(rounded)) throw new RangeError('Amount exceeds safe minor-unit range');
    return rounded;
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
        : toMinorUnits(operation.n ?? operation.amount ?? 0);
      const accountId = operation.accountId || fallbackAccountId;
      return {
        ...operation,
        kind: operation.type === 'income' || operation.type === 'expense' ? operation.type : (operation.kind || operation.k || 'expense'),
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
      cryptoTransactions: Array.isArray(source.cryptoTransactions) ? source.cryptoTransactions.map((trade) => ({...trade})) : [],
      cryptoQuotes: source.cryptoQuotes && typeof source.cryptoQuotes === 'object' && !Array.isArray(source.cryptoQuotes) ? {...source.cryptoQuotes} : {},
      debts: Array.isArray(source.debts) ? source.debts.map(debt => ({...debt, payments: Array.isArray(debt.payments) ? debt.payments.map(payment => ({...payment})) : []})) : [],
      goal: source.goal || {}
    };
  }

  function calculateAccountBalanceMinor(account, operations) {
    if (!account || typeof account !== 'object' || account.id == null) throw new TypeError('A valid account is required');
    const opening = account.opening != null && account.opening !== ''
      ? toMinorUnits(account.opening)
      : account.openingBalance != null && account.openingBalance !== ''
        ? toMinorUnits(account.openingBalance)
        : account.openingBalanceMinor != null ? Number(account.openingBalanceMinor) : 0;
    if (!Number.isSafeInteger(opening)) throw new RangeError('Invalid account opening balance');
    let balance = opening;
    for (const op of Array.isArray(operations) ? operations : []) {
      if (!op || typeof op !== 'object') continue;
      if (op.type === 'transfer') {
        if (String(op.from) === String(account.id)) {
          const amount = op.sourceAmountMinor != null && Number.isSafeInteger(Number(op.sourceAmountMinor))
            ? Number(op.sourceAmountMinor) : toMinorUnits(op.sourceAmount ?? op.amount ?? op.n ?? 0);
          balance -= amount;
        }
        if (String(op.to) === String(account.id)) {
          const amount = op.destinationAmountMinor != null && Number.isSafeInteger(Number(op.destinationAmountMinor))
            ? Number(op.destinationAmountMinor) : toMinorUnits(op.destinationAmount ?? op.amount ?? op.n ?? 0);
          balance += amount;
        }
      } else if (String(op.accountId) === String(account.id)) {
        const kind = op.type === 'income' || op.type === 'expense' ? op.type : (op.kind || op.k || '');
        if (kind !== 'income' && kind !== 'expense') continue;
        const amount = op.amountMinor != null && Number.isSafeInteger(Number(op.amountMinor))
          ? Number(op.amountMinor) : toMinorUnits(op.n ?? op.amount ?? 0);
        balance += kind === 'income' ? amount : -amount;
      }
      if (!Number.isSafeInteger(balance)) throw new RangeError('Account balance exceeds safe minor-unit range');
    }
    return balance;
  }

  function createTransfer(input) {
    const data = input && typeof input === 'object' ? input : {};
    const rawSourceAmount = Number(data.sourceAmount);
    const rawDestinationAmount = Number(data.destinationAmount);
    const sourceCurrency = normalizeCurrency(data.sourceCurrency);
    const destinationCurrency = normalizeCurrency(data.destinationCurrency);
    const from = data.from == null ? '' : String(data.from).trim();
    const to = data.to == null ? '' : String(data.to).trim();
    if (!from || !to || from === to) {
      throw new TypeError('Transfer requires two different valid accounts');
    }
    if (!Number.isFinite(rawSourceAmount) || rawSourceAmount <= 0 ||
        !Number.isFinite(rawDestinationAmount) || rawDestinationAmount <= 0) {
      throw new TypeError('Transfer amounts must be positive finite numbers');
    }
    const sourceAmountMinor = toMinorUnits(rawSourceAmount);
    const destinationAmountMinor = toMinorUnits(rawDestinationAmount);
    if (sourceAmountMinor <= 0 || destinationAmountMinor <= 0) {
      throw new TypeError('Transfer amounts must be at least one minor currency unit');
    }
    if (sourceCurrency === destinationCurrency && sourceAmountMinor !== destinationAmountMinor) {
      throw new TypeError('Same-currency transfers must preserve the amount');
    }
    const sourceAmount = fromMinorUnits(sourceAmountMinor);
    const destinationAmount = fromMinorUnits(destinationAmountMinor);
    const date = data.date || new Date().toISOString();
    let validTransferDate = Number.isFinite(new Date(date).getTime());
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const [year, month, day] = date.split('-').map(Number);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      validTransferDate = parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
    }
    if (!validTransferDate) throw new TypeError('Transfer date must be valid');
    return {
      id: data.id || null,
      type: 'transfer',
      from,
      to,
      amount: sourceAmount,
      n: sourceAmount,
      sourceAmount,
      destinationAmount,
      currency: sourceCurrency,
      sourceCurrency,
      destinationCurrency,
      exchangeRate: destinationAmount / sourceAmount,
      sourceAmountMinor,
      destinationAmountMinor,
      note: String(data.note || ''),
      date,
      rateToUSD: null,
      rateTimestamp: null,
      rateSource: 'manual-exchange-confirmation'
    };
  }

  function validateBackup(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new TypeError('Backup must be a JSON object');
    }
    const payload = ['OSETR', 'ONYX Finance'].includes(raw.app) && raw.data && typeof raw.data === 'object'
      ? raw.data : raw;
    if (!Array.isArray(payload.accounts) || !Array.isArray(payload.ops) ||
        !Array.isArray(payload.assets) || (payload.cryptoTransactions != null && !Array.isArray(payload.cryptoTransactions))) {
      throw new TypeError('Backup is missing required accounts, ops, or assets arrays');
    }
    if (payload.settings != null && (typeof payload.settings !== 'object' || Array.isArray(payload.settings))) {
      throw new TypeError('Backup settings must be an object');
    }
    if (payload.settings && payload.settings.wishlist != null && !Array.isArray(payload.settings.wishlist)) {
      throw new TypeError('Backup wishlist must be an array');
    }
    if (payload.settings && payload.settings.ratesToUSD != null &&
        (typeof payload.settings.ratesToUSD !== 'object' || Array.isArray(payload.settings.ratesToUSD))) {
      throw new TypeError('Backup exchange rates must be an object');
    }
    const optionalArrays = [
      'portfolioSnapshots', 'plannedEvents', 'debts', 'reconciliations',
      'investmentTransactions', 'cryptoTransactions'
    ];
    for (const field of optionalArrays) {
      if (payload[field] != null && !Array.isArray(payload[field])) {
        throw new TypeError('Backup ' + field + ' must be an array');
      }
    }
    if (payload.cryptoQuotes != null &&
        (typeof payload.cryptoQuotes !== 'object' || Array.isArray(payload.cryptoQuotes))) {
      throw new TypeError('Backup crypto quotes must be an object');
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


  function calculateCryptoPortfolio(transactions, quotes) {
    if (!Array.isArray(transactions)) throw new TypeError('Crypto transactions must be an array');
    const state = new Map();
    let realizedPnl = 0;
    const ordered = [...transactions].sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    for (const trade of ordered) {
      const symbol = String(trade.symbol || '').trim().toUpperCase();
      const quantity = Number(trade.quantity);
      const price = Number(trade.priceUSD);
      const fee = Number(trade.feeUSD || 0);
      if (!/^[A-Z0-9]{2,15}$/.test(symbol) || !Number.isFinite(quantity) || quantity <= 0 ||
          !Number.isFinite(price) || price <= 0 || !Number.isFinite(fee) || fee < 0 ||
          !['buy', 'sell'].includes(trade.type)) {
        throw new TypeError('Invalid crypto trade: check symbol, type, quantity, price and fee');
      }
      const holding = state.get(symbol) || {symbol, name: String(trade.name || symbol), quantity: 0, costBasisUSD: 0, averagePriceUSD: 0, realizedPnlUSD: 0};
      if (trade.type === 'buy') {
        holding.quantity += quantity;
        holding.costBasisUSD += quantity * price + fee;
      } else {
        if (quantity > holding.quantity + 1e-10) throw new RangeError('Cannot sell more ' + symbol + ' than the available balance');
        const average = holding.quantity > 0 ? holding.costBasisUSD / holding.quantity : 0;
        const pnl = quantity * price - fee - quantity * average;
        holding.realizedPnlUSD += pnl;
        realizedPnl += pnl;
        holding.costBasisUSD -= quantity * average;
        holding.quantity -= quantity;
        if (holding.quantity < 1e-10) { holding.quantity = 0; holding.costBasisUSD = 0; }
      }
      holding.averagePriceUSD = holding.quantity > 0 ? holding.costBasisUSD / holding.quantity : 0;
      if (!holding.name || holding.name === symbol) holding.name = String(trade.name || symbol);
      state.set(symbol, holding);
    }
    const holdings = [...state.values()].filter(x => x.quantity > 0).map(x => {
      const quote = quotes && quotes[x.symbol];
      const currentPriceUSD = quote && Number(quote.priceUSD) > 0 ? Number(quote.priceUSD) : null;
      const currentValueUSD = currentPriceUSD == null ? null : x.quantity * currentPriceUSD;
      const unrealizedPnlUSD = currentValueUSD == null ? null : currentValueUSD - x.costBasisUSD;
      return {...x, currentPriceUSD, currentValueUSD, unrealizedPnlUSD,
        unrealizedPnlPercent: unrealizedPnlUSD == null || x.costBasisUSD === 0 ? null : unrealizedPnlUSD / x.costBasisUSD * 100,
        quoteUpdatedAt: quote && quote.updatedAt || null,
        priceSource: quote && quote.source || null};
    });
    return {
      holdings,
      totalQuantity: holdings.length,
      totalValueUSD: holdings.every(x => x.currentValueUSD != null) ? holdings.reduce((s,x)=>s+x.currentValueUSD,0) : null,
      totalCostBasisUSD: holdings.reduce((s,x)=>s+x.costBasisUSD,0),
      unrealizedPnlUSD: holdings.every(x => x.unrealizedPnlUSD != null) ? holdings.reduce((s,x)=>s+x.unrealizedPnlUSD,0) : null,
      realizedPnlUSD: realizedPnl
    };
  }

  const api = Object.freeze({
    SCHEMA_VERSION,
    DEFAULT_CURRENCY,
    BASE_CURRENCY,
    toMinorUnits,
    fromMinorUnits,
    normalizeCurrency,
    migrate,
    validateBackup,
    createTransfer,
    calculateAccountBalanceMinor,
    convertMinorUnits,
    buildRatesToUSD,
    calculateCryptoPortfolio
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ONYXFinanceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
