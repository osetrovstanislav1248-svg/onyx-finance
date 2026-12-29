# ONYX Finance — Open Banking integration plan

Status: discovery / architecture phase  
First feasibility tracks: Monobank personal API and Raiffeisen Open Banking AIS  
Scope: AIS only (read account balances and transaction history). No payment initiation.

## Product goal

Let an ONYX user explicitly connect a bank account through the bank's own consent and authentication flow. ONYX may then import account metadata, balances and transactions that the user has authorised. Imported transactions must be reviewable, deduplicated and mapped to existing ONYX accounts without changing historical user-entered data.

## Agreed import behaviour

- Import both outgoing and incoming account transactions when the user grants AIS consent; the connection remains strictly read-only.
- Make expenses the primary experience: highlight spending, categories, recurring payments and merchant descriptions.
- Keep incoming payments visible in a separate income/cash-flow view so the user can understand the full financial picture; do not require manual entry when the authorised feed already supplies the transaction.
- Provide a simple filter to show expenses only, income only or all operations. The default dashboard should not be overloaded with every transaction.
- Read-only means ONYX cannot initiate transfers or payments. It does not eliminate privacy risk: transaction history is sensitive, so backend access, token storage, encryption and data minimisation remain mandatory.

## Important regulatory and delivery constraint

A public GitHub Pages PWA is not, by itself, an authorised Open Banking third-party provider. In Ukraine, providing account-information services (AIS) requires the appropriate NBU authorisation/registration and a qualified Open Banking certificate, or ONYX must work through a suitable authorised AIS partner/provider. The bank's production API is not available merely by adding a frontend button.

For the first release, do not collect bank passwords, PINs, OTP codes, card numbers, CVVs, private keys or bank-app credentials. Authentication and consent must happen only on the bank/provider's trusted pages/apps. Do not store provider client secrets or private certificates in this repository or browser code.

## Integration priority and verified bank capabilities

### Monobank — first personal-account feasibility track

Monobank publishes a personal Open API for the account owner. The owner obtains a personal token in the bank's API cabinet; the API exposes client/account information and statements. This is distinct from the corporate/provider API: provider access to customers' data is limited to companies authorised by the bank.

Implementation constraints from the official documentation:
- Client/account information and statement endpoints are rate-limited to one request per 60 seconds.
- A statement request covers at most 31 days plus one hour and returns at most 500 entries.
- If exactly 500 entries are returned, fetch earlier time slices and deduplicate by the bank's transaction id.
- Amounts and balances are represented in minor currency units; convert using the currency's exponent, never assume every currency has two decimals.
- Treat pending/held entries separately from booked transactions and reconcile changes without duplicating posted records.

A personal token must never be committed to GitHub, embedded in the public PWA bundle, placed in a URL, or written to logs. The public GitHub Pages frontend is not a safe secret-holding backend. Before live sync, select a secure deployment path for the user's own integration and verify the bank's CORS/network requirements. Do not ask the user to paste a token into chat.

Official documentation: https://api.monobank.ua/docs/index.html

### Raiffeisen — Open Banking AIS track

Raiffeisen's Open Banking service supports account-information access by a third-party provider with the customer's consent. The customer can review and revoke consents in MyRaif. Production access depends on the applicable TPP/provider authorisation, certificates, onboarding and consent flow; a PWA button alone cannot grant access.

Official starting points:
- https://raiffeisen.ua/uk/aem/pryvatnym-osobam/onlain-servisy/open-banking.html
- https://www.openbanking.com.ua/ecosystem/providers/raiffeisen/

**Delivery priority:** build the provider-neutral import/reconciliation contract first; pursue Monobank personal-account feasibility in parallel with Raiffeisen AIS provider onboarding. Do not advertise either bank as connected until a real authorised connection has been tested end-to-end.

## Architecture target

1. ONYX PWA: connection status, bank/provider selection, consent-expiry display, sync status, disconnect/revoke guidance, imported transaction review.
2. Backend integration service (not GitHub Pages): OAuth/consent redirect handling, provider API calls, secure token storage, scheduled/poll-based synchronisation, audit logs and rate limiting.
3. AIS adapter: bank/provider-specific implementation normalised into a provider-neutral ONYX schema.
4. Import pipeline: idempotency key per provider transaction, account mapping, pending/posted state, original description, amount, currency, booking/value date and source reference.
5. Categorisation: suggestions only at first; never silently overwrite user edits. Transfers between the user's own connected accounts must be detected and excluded from income/expense totals.
6. Security: least-privilege read-only access; encrypt secrets/tokens at rest; never log credentials or full sensitive account data; allow disconnect and deletion of imported provider data.

## Normalised transaction draft

- providerId
- connectionId
- externalAccountId
- externalTransactionId
- status (pending | booked)
- bookingDate / valueDate
- amount (signed decimal)
- currency (ISO 4217)
- description
- counterpartyName (optional)
- reference (optional)
- importedAt
- linkedOnyxAccountId
- categoryId (optional)
- userReviewed (boolean)

## Current implementation status (2026-12-27)

- Added an ONYX Assets sub-panel named "Підключені банки".
- The panel is an honest, non-connected UI scaffold: all bank statuses remain "Не підключено".
- It explains the agreed read-only AIS scope, expense-first presentation, income import, own-account transfer handling, consent and revoke flow.
- Raiffeisen is shown as the first feasibility candidate; monobank is also a feasibility candidate through its personal API. These are not live integrations or confirmed production availability.
- No bank credentials, tokens, account data or consent records are collected or stored by this UI.
- The PWA cache was bumped to `onyx-finance-v15` so installed copies can receive the updated app shell.
- Next technical gate: choose an authorised AIS provider/partner and obtain sandbox onboarding details. Only then can we implement the backend consent flow and real synchronisation.

## Delivery phases

### Phase 0 — feasibility (current)
- Confirm whether ONYX will apply for its own AIS authorisation or integrate through an authorised provider.
- Request Raiffeisen TPP onboarding/API documentation and sandbox access.
- Confirm technical certificate, consent, testing, contractual and security requirements.
- Keep the existing manual finance ledger unchanged.

### Phase 1 — backend and sandbox
- Choose hosting and a secrets manager.
- Implement consent redirect/callback and secure token storage.
- Implement Raiffeisen sandbox account/balance/transaction endpoints.
- Add contract tests and transaction normalisation.

### Phase 2 — ONYX user interface
- Add a Connected Banks screen.
- Display only truthful states: Not connected, Awaiting bank consent, Connected, Sync issue, Consent expired.
- Add review/import controls and safe disconnect behaviour.

### Phase 3 — controlled live pilot
- Complete provider/bank testing and required authorisation.
- Enable a small opt-in pilot.
- Verify duplicate prevention, own-account transfers, currency handling, revoked consent and data deletion.

## Acceptance criteria

- No bank credentials or one-time codes ever enter ONYX.
- No live connection is shown unless the provider confirms a valid connection.
- Re-syncing the same statement creates no duplicate transactions.
- Existing manual transactions and balances are not overwritten.
- Transfers between connected own accounts are not counted as income or expenses.
- The user can disconnect and see when consent expires.
- Bank data is not exposed in public GitHub files, client-side source or logs.

## Explicit non-goals for the first integration

- Payment initiation / making transfers from ONYX.
- Scraping bank-app screens or reading SMS notifications.
- Asking for card credentials, bank passwords, OTPs or remote access.
