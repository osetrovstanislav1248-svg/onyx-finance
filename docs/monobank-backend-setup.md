# OSETR Monobank integration

Status: secure backend deployed (Edge Function JWT verification enabled); PWA sign-in, connection, statement preview and review-first local import are implemented. A real bank connection has not yet been verified because the owner has not authorized a Monobank API token.

## Architecture

- The PWA signs the owner in with a Supabase email magic link.
- The browser sends the Monobank personal API token directly to `monobank-connection` over HTTPS.
- The function validates the token against Monobank's official client-info endpoint and encrypts the token and account IDs with AES-256-GCM before storing them.
- The browser never writes the Monobank token to localStorage, IndexedDB, backups, URLs, or logs. The token input is cleared after the request.
- The encrypted connection table has RLS enabled and no client policies. Only the server service role can access it.
- The PWA receives stable HMAC-derived opaque account references, not the bank's full account IDs. The server resolves those references after decrypting the stored connection.
- Statement retrieval is read-only, limited to a maximum 31-day window, 500 rows per response and one request per token every 60 seconds. The PWA blocks import when a response is truncated, requiring a narrower date range.
- Transactions are previewed before import. The owner selects an OSETR account of the same currency and a category for each selected transaction.
- Only selected, booked transactions with supported two-decimal precision are imported. Pending rows and currencies requiring more than two decimal places are excluded.
- The import creates a local backup first, uses a stable HMAC-derived account reference plus the bank transaction ID for duplicate detection, including after disconnect/reconnect, and preserves the existing OSETR ledger format.
- Disconnect deletes the encrypted bank connection; it does not delete previously imported ledger entries.
- No payments, transfers, or card controls are implemented.

## Supabase configuration

Project: `xrsgvgyrepdkbdovvecx` (EU West / Frankfurt).

Required Edge Function secrets:
- `APP_ORIGIN=https://osetrovstanislav1248-svg.github.io` (exact origin, no trailing slash).
- `BANK_TOKEN_ENCRYPTION_KEY`: base64 of exactly 32 cryptographically random bytes.

Supabase's standard `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are read server-side by the function. Never expose the service-role key or encryption key in the PWA or GitHub.

### Auth redirect allow-list

In Supabase Dashboard → Authentication → URL Configuration, add this Redirect URL:

`https://osetrovstanislav1248-svg.github.io/onyx-finance/**`

The PWA sends the current app URL as `emailRedirectTo`. Keep email magic-link sign-in enabled. The default Supabase email sender is rate-limited; configure custom SMTP before broad production use.

## Deployment and schema

- Migration `20261229000100_bank_provider_connections.sql` creates the encrypted connection table with RLS and no client policies.
- Migration `20261229000200_monobank_sync_throttle.sql` creates the atomic per-user statement request throttle.
- Edge Function `monobank-connection` is deployed with JWT verification enabled (JWT verification enabled).
- Function actions: `connect`, `status`, `disconnect`, `sync`.

## Verification still required

1. Add the Auth redirect URL above.
2. Sign in to OSETR using the magic link.
3. Create a personal API token in Monobank and submit it only in the OSETR bank form (never paste it into chat).
4. Confirm account list and statement preview.
5. Test a small date range; review categories and exclude own-account transfers/refunds where appropriate.
6. Import a small sample and verify account balances, duplicate detection, income/expense classification and backup.
7. Verify disconnect and reconnection.

No end-to-end claim should be made until these owner-authorized steps pass with a real Monobank account.
