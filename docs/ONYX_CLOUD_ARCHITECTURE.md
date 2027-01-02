# ONYX Cloud — architecture foundation

## Product decision

ONYX remains **Offline First**. Local browser storage (localStorage compatibility layer + IndexedDB durable snapshot/outbox) is authoritative for everyday use. Cloud backup is now implemented as an optional encrypted snapshot. It is enabled by the user after email authentication and a separate encryption passphrase; it is not active until the user completes the first upload.

## Target architecture

- **Identity:** Supabase Auth (email-based account, verification and recovery).
- **Database:** Supabase Postgres, isolated by authenticated user through Row Level Security (RLS).
- **Client encryption:** encrypt the complete ONYX snapshot on the device before any network request. The database stores ciphertext, nonce, KDF salt, algorithm and schema metadata only.
- **Sync:** optimistic version checks and explicit conflict handling; never silently overwrite a newer device snapshot.
- **Devices:** per-account device registry so a user can review and revoke devices.
- **Offline:** local saves continue synchronously; IndexedDB outbox queues the latest local revision. Sync is a later optional layer.
- **Backups:** retain user-controlled export/import independently of cloud sync.

## Security boundaries

1. Never put a Supabase service_role key, database password, encryption key, or user password in frontend code, GitHub, or a public environment file.
2. A Supabase publishable/anon key is not a secret, but RLS is mandatory. Do not create public read/write policies.
3. Encrypt before upload with authenticated encryption (planned AES-256-GCM). The encryption key must be derived/managed on-device and must never be sent to Supabase.
4. Account authentication and data-encryption recovery are separate concerns. Account password reset alone must not silently decrypt financial backups. A recovery-key flow must be designed and tested before real users store cloud data.
5. Do not upload contacts, bank credentials, payment credentials, or unencrypted financial records.
6. No payments, transfers, or other banking write operations are part of ONYX Cloud.

## Database foundation

Migration: supabase/migrations/20261227000100_onyx_cloud_foundation.sql.

- onyx_encrypted_snapshots: one encrypted snapshot per authenticated user.
- onyx_devices: per-user device registry.
- RLS binds every row to auth.uid(); anonymous access is revoked.
- No Edge Functions, service-role usage, scheduled jobs, or cloud sync are introduced yet.

## Client contract

`src/cloud-sync.js` encrypts snapshots in the browser with PBKDF2-SHA-256 (310,000 iterations) and AES-256-GCM before sending them to the authenticated PostgREST endpoint. The server stores ciphertext only. A separate passphrase is required after reinstall; it is never stored or sent to Supabase. Optimistic server-version checks stop concurrent overwrites. A newer local snapshot is never replaced without an explicit user choice.

## Planned rollout

1. Finish local persistence, quota/corruption recovery and export/import validation.
2. Add encryption and recovery-key design with independent tests and security review.
3. Configure a Supabase project and apply the SQL migration.
4. Implement sign-up/sign-in and device management, while cloud sync remains opt-in.
5. Implement encrypted upload/download with optimistic concurrency and conflict UI.
6. Test two devices, offline edits, simultaneous edits, account recovery, revoked devices and restore from backup.
7. Only then offer cloud sync in ONYX settings; default remains local-only until the user opts in.

## Local development configuration

Do not commit real values. When runtime configuration is introduced, only the project URL and publishable/anon key may be public client settings. Server-only keys must remain in hosting secrets and must never be exposed to the static PWA.
