# Secure Monobank connection foundation

Status: backend deployed; PWA integration is implemented in the feature branch. Live owner authorization and end-to-end verification are still pending.

## Scope

This Edge Function implements the first secure server-side step for the Monobank personal API:
- Requires an authenticated Supabase user JWT.
- Accepts a personal API token only in a TLS-protected POST body.
- Validates the token against Monobank's official client-info endpoint.
- Encrypts the token and bank account identifiers with AES-256-GCM before storing them.
- Stores encrypted payloads in a table with RLS enabled and no client policies; only the server service role can access it.
- Supports connection status and disconnect/delete.
- Supports user-initiated read-only statement retrieval for one selected account and a bounded date range.
- Enforces a server-side atomic 60-second request slot per user's Monobank token.
- Normalizes signed minor-unit transactions, pending/held status, transaction IDs, dates, counterparty and reference fields.
- Never returns the token, raw bank account IDs, balances, or raw bank response. Account selectors are user-specific SHA-256 references.
- Does not initiate payments or transfers, and does not persist statement rows on the server; the response is intended for local review/import.

The GitHub Pages PWA must not store bank tokens in localStorage, IndexedDB, backups, URLs, logs, or GitHub. The browser should send a token directly to this function only after Supabase authentication is enabled and the function is deployed.

## Required Supabase secrets

Set these in the Supabase project Edge Function secrets manager — never commit them:
- APP_ORIGIN: exact HTTPS origin of the deployed OSETR PWA (no trailing slash).
- BANK_TOKEN_ENCRYPTION_KEY: base64 encoding of exactly 32 cryptographically random bytes.
- SUPABASE_URL
- SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY

Supabase's service-role key and the encryption key are server-only. Never put them in GitHub Actions artifacts, PWA environment variables, or browser code.

## Deployment gate

1. Create/configure the Supabase project and apply migrations.
2. Set the server secrets above.
3. Deploy monobank-connection with JWT verification enabled.
4. Configure Supabase Auth and an approved sign-in method for the owner.
5. The PWA uses Supabase email magic-link authentication and sends the token directly to the function; it clears the input immediately and does not persist the token.
6. Configure the exact GitHub Pages URL in Supabase Auth URL Configuration and ensure email sign-in is enabled.
7. Verify connect, status, disconnect, invalid token, wrong origin, unauthenticated request, statement date-window validation, rate limiting and currency mapping before importing any rows.

## Important limitations

- The backend is deployed, but this is not a live bank integration until the owner signs in, authorizes a Monobank token and completes an end-to-end test.
- The function validates and stores an encrypted token/account snapshot and can fetch a read-only statement for a selected account. It does not fetch balances.
- Statement rows are returned to the authenticated client for local review; the backend does not write to the OSETR ledger. The current PWA integration is preview-only and intentionally does not import rows yet.
- The endpoint allows one statement request per token every 60 seconds, validates the maximum 31-day-plus-one-hour window and flags 500-row responses for an earlier time slice.
- Currency normalization currently recognizes UAH, USD, EUR, PLN, GBP, JPY and KWD numeric ISO codes. The current OSETR ledger stores two decimal places; values requiring additional precision are rejected by the ledger adapter instead of rounded.
- Account identifiers and the token are stored together only inside the encrypted payload. The public table contains ciphertext, nonce, key version and minimal timestamps/counts.
- Disconnect deletes the encrypted server record. If the user also wants historical imported transactions deleted, that must be a separate explicit action and must not silently delete manually entered records.
