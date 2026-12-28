# ONYX Finance — Product & Data Architecture

**Product direction:** unified personal-finance system + professional investment terminal.  
**Internal reporting anchor:** USD for consistent cross-currency calculations.  
**User display preference:** each user chooses one or more preferred display currencies (for example UAH + USD, or PLN + EUR); the selection is editable at any time and does not change stored transaction/account currencies. Native account/asset currency remains visible where relevant.  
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

- Users can select one or several preferred display currencies from the supported currency list and change the selection at any time.
- Every summary converts into the selected display currencies using timestamped FX rates; missing rates are clearly flagged instead of guessed.
- Changing display preferences never changes account currencies, original transaction amounts, or historical ledger records.
- Store every monetary value in its **original currency**; never overwrite it with a converted amount.
- Each account and asset has an ISO 4217 currency code (for example USD, UAH, EUR).
- USD is the reporting/base currency. Convert for summaries using a rate snapshot with a timestamp and source.
- Each transaction stores original amount, currency, and the exchange-rate snapshot used for its USD reporting value.
- Transfers between accounts preserve source and destination amounts and the applied FX rate. A transfer is not income or expense.
- Exchange conversions are explicit ledger events with source amount, destination amount, currencies, rate, fee and timestamp.
- Historical reports use the transaction's saved rate, not today's rate.
- Missing/stale rates must be visible; do not silently substitute a guessed rate.
- The initial automatic FX provider is the National Bank of Ukraine public JSON endpoint; convert its UAH-denominated quotes into USD-per-currency rates and derive cross-rates consistently.
- Refresh FX data on app startup when missing or older than six hours, and when connectivity returns; retain the last successful snapshot locally for offline use.
- Store provider, retrieval timestamp and source quote date. Allow manual rate overrides, clearly label their source, and never rewrite historical transaction snapshots when current rates refresh.
- Crypto quantity is stored separately from its market price. Valuation is quantity × quote-currency price, then converted to USD.

## Core data entities

- **UserSettings:** baseCurrency, displayCurrencies, locale, theme, rateProvider, privacy preferences.
- **Account:** id, name, type, currency, openingBalance, institution, archivedAt.
- **Transaction:** id, type, date, originalAmount, currency, accountId, categoryId, note, tags, rateToUSD, rateTimestamp, rateSource.
- **Transfer:** id, date, sourceAccountId, destinationAccountId, sourceAmount, destinationAmount, sourceCurrency, destinationCurrency, fxRate, fee, note.
- **Category / Tag:** id, name, kind, icon, color, parentId, archivedAt.
- **Asset / Holding:** id, class, name, ticker, quantity, currency, costBasis, fees, currentPrice, priceSource, lastPriceAt, accountId.
- A manually valued asset may optionally reference `linkedAccountId` when the same underlying value is already represented by an account balance (for example, a deposit account). Net Worth excludes that manual record while the linked account exists; if the account is removed, the asset becomes independent again.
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


## Receipt & document intelligence

- Allow users to photograph or upload receipts and other purchase documents from the phone or laptop.
- Extract merchant, receipt date/time, currency, subtotal, tax, discounts, total and individual line items (description, quantity, unit price, line total).
- Categorize each line item independently (for example, beer → alcohol, juice/water → drinks, bread → groceries, cheese → dairy), using editable user rules and remembered corrections.
- Present a review screen before posting. Never silently book uncertain OCR results; highlight low-confidence fields and allow correction, merge, split or exclusion of lines.
- Save one purchase transaction with itemized lines and category allocations. The sum of line items, discounts, fees and total must reconcile; show a warning when it does not.
- Support partial receipts, blurry photos, multiple pages/images and manual entry fallback.
- Keep the original image optional and user-controlled; explain retention and allow deletion. Do not send receipt images to a third-party OCR/AI provider without clear disclosure and user action/consent.
- OCR and categorization may use on-device capabilities where practical; cloud AI can be an optional enhancement. The ledger must remain usable when recognition is unavailable or offline.
- Learn from corrections only within the user's own account unless a future, explicitly disclosed shared model is introduced.


## Backup and restore
- The browser stores the working dataset locally; users can export a versioned ONYX JSON backup and restore either the wrapped current format or compatible legacy raw JSON.
- Restore validates the file and migrates it before touching live data, previews record counts, requires explicit confirmation, and attempts to download a pre-restore snapshot. The import is processed in the browser and is not uploaded to a server.
- JSON is the full-fidelity backup format. Spreadsheet/PDF reporting remains a separate reporting feature.

 
## Crypto portfolio ledger (schema v3)

- Crypto holdings are derived from a separate `cryptoTransactions` ledger, not generic assets or bank balances.
- Each buy/sell stores coin symbol and Binance USDT trading-pair mapping, quantity, USD unit price, USD fee, trade date and optional note. No exchange credentials, private keys or seed phrases are collected.
- Cost basis uses weighted-average cost. Buy fees increase cost basis; sell fees reduce net proceeds. Sells exceeding available quantity are rejected. Realized P/L is recorded at sale; unrealized P/L is current value less remaining cost basis.
- Portfolio quotes are sourced from Binance public market-data endpoints, batched by held trading pairs, and cached locally. Refresh is throttled to 15 minutes unless manually requested; cached quotes remain visible offline with their timestamp. CoinMarketCap Keyless API supplies global market capitalization, 24-hour volume, BTC dominance and Fear & Greed, refreshed at most every six hours and cached separately.
- Binance public market-data endpoints do not require exchange credentials; use market-data-only routes and never request trading permissions. CoinMarketCap Keyless routes are a shared public access pool with no numeric quota published on the Keyless page; the app therefore makes only two optional calls per six hours and treats the data as supplemental. If later using an authenticated CoinMarketCap Basic key, it provides 15,000 monthly credits and 50 requests/minute, but the key must stay on a protected server and never in the public client code.
- Legacy backups migrate with empty crypto ledger/quotes; new backups include both. Restore remains local.


## Crypto import and reporting

- Provide a review-first import flow for exchange trade-history CSV files. Never write parsed rows directly into the portfolio before explicit confirmation.
- Detect common date, side, market/symbol, quantity, price and fee columns; normalize supported quote currencies (USD, USDT, USDC, BUSD) as approximate USD values and clearly disclose the approximation.
- Reject or flag unsupported symbols, unknown trade sides, malformed dates, unsupported quote/fee currencies and incomplete rows; never guess missing values.
- Detect likely duplicates using trade type, symbol, quantity, price and timestamp before import. Validate the resulting complete ledger with the portfolio calculator so oversells and inconsistent history are rejected.
- Export the crypto ledger as CSV and generate a printable portfolio report containing current holdings, cost basis, realized/unrealized P&L, fees and trade history; users can save the print view as PDF from the browser.
- Image screenshots and exchange PDF statements require a separate OCR/document-extraction layer. Do not claim they are parsed until that layer is implemented and tested. Any future OCR must show a field-level review screen, confidence/uncertain fields, and explicit user confirmation before ledger changes. Keep source files local unless the user explicitly opts into a disclosed cloud-processing service.


## Net Worth aggregation

- Report consolidated net worth in USD as: account balances + independent manual assets + current crypto market value + outstanding receivables − outstanding payables.
- Account balances, manually valued assets, crypto holdings and debt balances are separate source categories. Do not infer that two records are duplicates based on their names or amounts.
- Manual assets can explicitly link to an account through `linkedAccountId` when they represent the same underlying value; linked assets are excluded from the total while the account exists. If that account is deleted, the manual asset is included again.
- Convert every fiat balance using a positive saved `ratesToUSD` rate. If any required rate is missing or invalid, show the missing source and withhold the consolidated total rather than silently treating it as zero or guessing.
- If any open crypto holding has no current quote, withhold the consolidated total and identify the missing crypto valuation. Keep zero holdings distinct from unavailable quotes.
- Debt balances use outstanding principal after recorded repayments. Receivables increase net worth; payables reduce it. Repayment records do not independently change account balances, so only record the corresponding cash movement as an account operation when it actually occurs.
- Net Worth history snapshots are recorded only when the complete valuation is available. Display component totals and missing-data reasons alongside the headline figure.

## Personal ownership & optional sharing

- ONYX Finance is a single-person personal finance application by default. Each installation and its dataset belong to one user; there are no mandatory family, household, or multi-user workspaces.
- All financial records remain private unless the owner deliberately shares a selected item or report.
- Sharing is selective and read-only by default. Initial shareable outputs may include a generated monthly report, a selected savings goal, or a chosen budget/summary. Sharing one item must never grant access to the full ledger, accounts, debts, crypto holdings, or other private modules.
- Before sharing, show exactly what fields and date range will be visible, who will receive it, and whether access is link-based or recipient-specific. Never expose account identifiers, card details, credentials, private notes, or unrelated transactions.
- The owner can revoke a live share and set an expiry. Where a static export has already been downloaded or copied by its recipient, explain that revocation cannot retrieve that copy.
- Provide a safe share preview and explicit confirmation before creating a link or invoking the device share sheet. Do not silently publish or upload financial data.
- Keep local/offline use and local backup/restore fully functional; optional sharing must not require an account or cloud sync for the core app.
- Do not implement shared editing, shared balances, or cross-user access to the underlying ledger as part of the initial sharing feature. Revisit only if the product direction is explicitly changed.
- The first shipped share action is a preview-first monthly cash-flow summary containing only aggregate income and expense totals by currency. It excludes account names, balances, categories, notes and individual operations, then uses the device share sheet or a copy-to-clipboard fallback. No report is transmitted until the user chooses a recipient/action.
