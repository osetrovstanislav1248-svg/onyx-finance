# ONYX Finance — Product & Data Architecture

**Product direction:** unified personal-finance system + professional investment terminal.  
**Base reporting currency:** USD.  
**Display:** native account/asset currency and USD equivalent together; UAH equivalent when useful.  
**UX:** Ukrainian first, mobile-first, premium Black Onyx / Royal Emerald visual identity.

## Product modules

1. **Overview** — consolidated net worth, liquid balances, monthly cash flow, asset allocation, recent activity, goals and alerts.
2. **Operations** — income, expenses, transfers, exchange conversions, recurring operations, split transactions, attachments/notes, edit/delete, categories and tags.
3. **Accounts** — cash, bank cards, bank accounts, deposits, savings, exchange balances and custom account types; every account has its own currency.
4. **History** — full searchable/filterable ledger with date ranges, account, category, type and amount filters.
5. **Analytics** — income/expense trends, category breakdown, cash flow, account balances, net-worth history, asset allocation and realized/unrealized P&L.
6. **Investments** — crypto, OVDP/bonds, deposits, equities/funds and custom assets; quantity, cost basis, fees, valuation, price source, profit/loss and performance history.
7. **Budgets** — monthly/category budgets, rollover policy, thresholds and progress.
8. **Goals** — target amount, target date, contributions, progress and linked accounts/assets.
9. **Debts** — money owed to/from others, principal, due dates, repayment history and status.
10. **Recurring & reminders** — salary, rent, utilities, subscriptions, loan payments and scheduled reminders.
11. **Settings & data** — currencies, exchange-rate source, categories, appearance, export/import, backup/restore and privacy controls.

## Currency architecture

- Store every monetary value in its **original currency**; never overwrite it with a converted amount.
- Each account and asset has an ISO 4217 currency code (for example USD, UAH, EUR).
- USD is the reporting/base currency. Convert for summaries using a rate snapshot with a timestamp and source.
- Each transaction stores original amount, currency, and the exchange-rate snapshot used for its USD reporting value.
- Transfers between accounts preserve source and destination amounts and the applied FX rate. A transfer is not income or expense.
- Exchange conversions are explicit ledger events with source amount, destination amount, currencies, rate, fee and timestamp.
- Historical reports use the transaction's saved rate, not today's rate.
- Missing/stale rates must be visible; do not silently substitute a guessed rate.
- Crypto quantity is stored separately from its market price. Valuation is quantity × quote-currency price, then converted to USD.

## Core data entities

- **UserSettings:** baseCurrency, displayCurrencies, locale, theme, rateProvider, privacy preferences.
- **Account:** id, name, type, currency, openingBalance, institution, archivedAt.
- **Transaction:** id, type, date, originalAmount, currency, accountId, categoryId, note, tags, rateToUSD, rateTimestamp, rateSource.
- **Transfer:** id, date, sourceAccountId, destinationAccountId, sourceAmount, destinationAmount, sourceCurrency, destinationCurrency, fxRate, fee, note.
- **Category / Tag:** id, name, kind, icon, color, parentId, archivedAt.
- **Asset / Holding:** id, class, name, ticker, quantity, currency, costBasis, fees, currentPrice, priceSource, lastPriceAt, accountId.
- **ValuationSnapshot:** entityId, timestamp, amount, currency, rateToUSD, source.
- **Budget:** id, period, categoryId, limit, currency, rollover.
- **Goal:** id, name, targetAmount, currency, targetDate, contributions.
- **Debt:** id, direction, counterpartyLabel, principal, currency, dueDate, status, repayments.
- **RecurringRule:** id, template, cadence, nextRunAt, endAt, enabled.
- **Backup metadata:** schemaVersion, exportedAt, checksum where supported.

## Engineering principles

- Preserve existing local user data during every schema migration. Migrations must be versioned, idempotent and tested against the current `fincontrol_v1` format.
- Keep calculations in pure functions, separate from UI rendering.
- Use decimal-safe monetary arithmetic (integer minor units or a decimal library); avoid floating-point drift for financial totals.
- Do not store bank passwords, card numbers, seed phrases or private keys.
- Treat market prices and FX rates as external, timestamped data; show source and last update.
- Make the app usable without a network for manual ledger entry. Network-dependent quotes/sync can degrade gracefully.
- Keep export/restore available before introducing risky storage changes.
- Build all modules against one shared ledger and valuation model; avoid independent balances that can disagree.

## Delivery approach

The product scope includes every module above. Implementation is delivered in tested, compatible increments: first the versioned multi-currency foundation and migration, then shared ledger/accounts, then analytics and planning, then investment valuation and automation, followed by sync/offline hardening. This sequencing is an engineering dependency order, not a reduction in product scope.
