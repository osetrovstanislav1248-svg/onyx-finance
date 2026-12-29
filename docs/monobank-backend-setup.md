# Secure Monobank connection foundation

Status: source scaffold only — not deployed and not connected to a bank.

## Scope

This Edge Function implements the first secure server-side step for the Monobank personal API:
- Requires an authenticated Supabase user JWT.
- Accepts a personal API token only in a TLS-protected POST body.
- Validates the token against Monobank's official client-info endpoint.
- Encrypts the token and bank account identifiers with AES-256-GCM before storing them.
- Stores encrypted payloads in a table with RLS enabled and no client policies; only the server service role can access it.
- Supports connection status and disconnect/delete.
- Never returns the token, full account IDs, balances, or raw bank response.
- Does not implement statement sync yet; no payment or transfer endpoints exist.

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
5. Only then add the PWA connection form that posts the token directly to the function; do not persist the input.
6. Verify connect, status, disconnect, invalid token, wrong origin, unauthenticated request, and rate-limit responses before enabling statement sync.

## Important limitations

- This is not a live bank integration until the function is deployed and the owner authorizes a token.
- The function currently validates and stores an encrypted token/account snapshot only; it does not fetch statements or balances.
- Monobank personal API rate limits still apply. Statement synchronization must enforce the documented request interval, date-window and pagination limits and deduplicate by account plus transaction ID.
- Account identifiers and the token are stored together only inside the encrypted payload. The public table contains ciphertext, nonce, key version and minimal timestamps/counts.
- Disconnect deletes the encrypted server record. If the user also wants historical imported transactions deleted, that must be a separate explicit action and must not silently delete manually entered records.
