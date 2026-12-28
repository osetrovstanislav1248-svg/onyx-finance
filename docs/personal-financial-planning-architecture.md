# ONYX Finance — Personal Financial Life Planner Architecture

Status: product architecture / staged delivery
Last reviewed: 2026-12-27
Principle: extend the existing ONYX Finance application; do not replace it or create a disconnected second app.

## 1. Product vision

ONYX Finance should grow from a personal finance tracker into a personal financial life-planning system. It should help a person understand:

1. Where am I financially today?
2. What income, expenses and obligations are coming next?
3. What can I realistically achieve over the next 1, 5, 10 or more years?

The product must remain understandable to a non-expert. Complexity belongs behind drill-down screens, not on the home screen.

## 2. Product pillars

### ONYX MONEY — present reality

The existing finance application remains the foundation:
- Accounts, cash, balances, currencies and exchange rates.
- Income, expenses, transfers and transaction history.
- Crypto portfolio, exchanges and wallets.
- Deposits, government bonds, investments and manually tracked assets.
- Liabilities and net worth.
- Imports, exports, backup and restore.

Do not remove or silently reinterpret existing functionality.

### ONYX FLOW — near-future cash flow

A forward-looking calendar and forecast:
- Planned income and expenses.
- Recurring bills, subscriptions and household payments.
- One-off future events: gifts, birthdays, anniversaries, holidays, travel and purchases.
- Expected salary, bonuses, deposit interest, bond coupons/redemptions, rent, dividends and staking rewards.
- Upcoming, due, overdue and completed events.
- Forecasted account liquidity and expected balance before the next income date.

A planned event is not a ledger transaction. It must not change account balances, actual income/expense totals or transaction history until the user confirms it or an authorised import is reconciled to it.

### ONYX WEALTH — long-term goals and scenarios

- Goals: home, car, education, wedding, business capital, emergency reserve, passive income and financial independence.
- Target amount and date/age, current starting capital, contributions and frequency.
- Editable assumptions for inflation, fees, taxes and investment returns.
- Conservative, base and growth scenarios. These are user-defined assumptions, not guarantees or risk ratings.
- Projected capital, required contributions, estimated target date, shortfall/surplus and inflation-adjusted value.
- Financial-independence planning that distinguishes income-only capital targets from total-return withdrawal simulations.

### Cross-cutting: Financial Health and ONYX Advisor

Financial Health should explain its components rather than produce an opaque score:
- Cash-flow balance and savings rate.
- Emergency-reserve coverage in months of essential expenses.
- Debt burden.
- Upcoming liquidity pressure.
- Goal progress and savings regularity.
- Diversification/concentration only where data quality supports it.

Missing data means “not enough information”, not zero. Do not reward risky returns or treat low wealth as a personal failure.

ONYX Advisor is a later layer. It may explain observed trends, compare scenarios, highlight liquidity pressure and answer questions using the user's records. It must distinguish observed facts, user plans and assumptions. It must not initiate payments, transfers, trades or investment execution.

## 3. Navigation and information architecture

Proposed top-level areas:
- Home
- Operations / History
- Accounts & Assets
- Cash Flow
- Wealth Planner
- Financial Health
- Analytics
- Settings & Data

The Home screen should show a restrained summary of:
- Current financial position.
- What is happening now.
- The next important income/expense events.
- Progress toward one or two priority goals.

Use progressive disclosure: summary first, details on demand. Avoid duplicate totals and avoid combining overlapping asset values into misleading grand totals.

## 4. Core data principles

- One source of truth for actual transactions and balances.
- Planned events live separately from actual ledger transactions.
- Preserve original currency and native amount; convert only for reporting using known exchange rates.
- Clearly label certainty: confirmed schedule, expected, estimate or scenario.
- Every forecast must show its assumptions and last-updated date.
- Variable investment income (especially staking) is uncertain; show token quantity separately from estimated fiat value.
- Bond redemption of principal is not interest or profit.
- Deposit interest is calculated only from known principal, rate, term, payment schedule and applicable tax assumptions.
- Own-account transfers are not income or expenses.
- Reconciliation must be idempotent: the same imported transaction cannot be linked twice.
- User corrections take precedence over automatic categorisation suggestions.

### Planned cash-flow event draft

Fields:
- id, title, direction (inflow | outflow | reminder)
- category, amount, currency, expectedDate
- recurrence rule and occurrence overrides
- reminderLeadDays
- optional accountId, assetId or goalId
- certainty (confirmed | expected | estimate | scenario)
- status (planned | due | overdue | completed | cancelled)
- actualTransactionId (optional)
- notes, createdAt, updatedAt

Recurring series must support editing one occurrence or the whole series. Variable estimates such as fuel or utilities must be labelled as estimates. Completing an event must either link an actual transaction or create one only after explicit user confirmation.

## 5. Wealth-planning calculations

For a starting capital P, periodic contribution C, periodic return r and n periods, with contributions at period end:

FV = P × (1+r)^n + C × (((1+r)^n - 1) / r), when r != 0.
When r = 0: FV = P + C × n.

Beginning-of-period contributions require multiplying the contribution component by (1+r). Convert effective annual rates to the chosen periodic rate correctly; do not blindly divide an effective annual rate by 12.

Every result must disclose assumptions and must not imply guaranteed returns. Show nominal and inflation-adjusted projections separately.

## 6. Existing technical foundation and non-negotiable safeguards

Current application:
- GitHub repository: osetrovstanislav1248-svg/onyx-finance
- PWA hosted on GitHub Pages.
- Existing local storage key: fincontrol_v1.
- Existing tabs and ledger, accounts, assets, goals, crypto, rates, import/export and backup/restore functionality.
- Existing data is stored locally in the user's browser; it is not stored in the public repository.

Rules for future development:
1. Do not rewrite index.html from scratch.
2. Do not change or discard fincontrol_v1 without a versioned migration and tests.
3. Do not clear local storage, site data or user records as a deployment workaround.
4. Preserve backward compatibility for backup/restore.
5. Add schema changes with explicit migration, validation and recovery path.
6. Keep secrets, API keys, bank credentials, tokens, certificates and private keys out of the repository and browser code.
7. If the app shell changes, bump the service-worker cache version and verify the Pages deployment before asking the user to refresh.
8. Keep the existing PWA and current manual finance functionality working throughout development.

## 7. Open Banking boundary

Open Banking remains a separate integration workstream documented in docs/open-banking-integration.md.

Agreed scope:
- Explicitly consented, read-only account information.
- Import both expenses and incoming payments.
- Expense-first presentation, with income available for complete cash-flow reporting.
- No payment initiation, transfers or trading.
- No collection of bank passwords, PINs, OTPs, card numbers/CVV, seed phrases or private keys.
- Production integration requires an appropriately authorised AIS provider/partner and secure backend; GitHub Pages alone is not sufficient.

Planned events must be reconciled with imported transactions without double-counting.

## 8. Competitor landscape and positioning hypothesis

Initial market scan (2026-12-27) found overlapping products:
- finerd.ai: personal/family/business finance, bank connections, crypto/investments, receipts, AI categorisation and financial planning.
- Midni: Ukrainian personal finance, bank imports, budgets, goals, payment calendar, assets and family accounting.
- Monarch Money: budgeting, accounts, investments, net worth and goals.
- ProjectionLab: long-term financial planning, retirement and scenario modelling.
- Kubera: broad net-worth and asset tracking.
- Saldo: personal, family and business finance management.

Therefore, “all finances in one place” is not a unique selling proposition by itself. ONYX must not compete by merely copying a feature checklist.

Positioning hypothesis to validate:
“An understandable personal financial operating system that connects today's money, the next 90 days of cash flow, and long-term life goals in one coherent plan.”

Potential differentiators to test:
- A cohesive bridge between actual transactions, upcoming life events and long-term goals.
- A clear forecast of available cash after upcoming obligations and before the next income.
- Ukrainian financial context: UAH, local banking, deposits, OVDP, local tax assumptions and available integrations.
- Unified crypto holdings across exchanges and wallets with source-level drill-down.
- Explainable Financial Health indicators and transparent scenario assumptions.
- Premium, uncluttered interface with a simple overview and detailed tools only when requested.

These are hypotheses, not proven competitive advantages. Validate them through hands-on competitor testing and interviews with target users before major investment.

## 9. Delivery roadmap

### Phase A — foundation
- Inspect existing storage schema, goals and recurring items.
- Define versioned data structures and migration tests.
- Reuse shared date, currency and amount utilities.
- Preserve backup/restore compatibility.

### Phase B — Cash Flow MVP
- Manual planned inflow, outflow and reminder.
- Recurrence, occurrence overrides and status lifecycle.
- In-app upcoming and overdue list.
- Calendar and 7/30/90-day forecast.
- Planned events kept separate from actual ledger.

### Phase C — investment schedules
- Deposit interest, OVDP coupons/redemptions and staking estimates.
- Separate principal return from income.
- Confirmation and reconciliation flow.

### Phase D — Wealth Planner MVP
- Goals and contribution plans.
- Three editable scenarios.
- Required contribution and target-date calculations.
- Inflation-adjusted projections and assumption disclosures.

### Phase E — Financial Health
- Transparent component indicators.
- Missing-data handling.
- Actionable, non-judgmental explanations.

### Phase F — integrations and Advisor
- Open Banking after provider/regulatory feasibility.
- AI explanations only after data quality, privacy and consent boundaries are established.

## 10. Investment gates

Do not make a large financial commitment based only on enthusiasm or a feature list.

Gate 1 — Product proof:
- Working MVP with safe data migrations.
- 10–20 target users test real workflows.
- Evidence of repeated weekly use and clear willingness to pay.

Gate 2 — Market proof:
- Competitor teardown and feature/price comparison.
- Interviews with users who currently combine banking apps, spreadsheets and investment trackers.
- Test a clear positioning statement and landing page.

Gate 3 — Technical and legal proof:
- Security and privacy review before any live bank connection.
- Trademark clearance for ONYX Finance in intended markets.
- Written IP ownership/assignment agreements with every contributor.
- Review whether any genuinely novel technical implementation merits patent advice before public disclosure.

Gate 4 — Commercial proof:
- Test pricing and retention.
- Model infrastructure, data-provider, compliance, support and acquisition costs.
- Invest in scale only when retention and unit economics are credible.

## 11. Intellectual property checklist

- Conduct a trademark clearance search for “ONYX Finance” and similar marks in relevant classes and target countries before spending materially on branding.
- Consider trademark registration for the name and logo.
- Keep dated records of product requirements, designs, code contributions and releases.
- Ensure contributor agreements assign the necessary economic IP rights to the product owner/company.
- Consider voluntary copyright registration for the computer program and original design materials as evidentiary support.
- Patent only a specific technical invention after an IP professional assesses novelty, inventive step, technical character and prior art.
- Do not assume the general idea of a personal finance planner or ordinary business logic can be patented.
- Before disclosing a potentially patentable technical invention, obtain advice on filing strategy and disclosure risks.

This document is a product and engineering plan, not legal, investment or regulatory advice.
