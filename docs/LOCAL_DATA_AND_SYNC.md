# ONYX Finance — local storage and future sync contract

## Current offline behavior

- The app continues to write the complete finance state synchronously to `localStorage` under `fincontrol_v1`. This keeps existing screens, backup/restore, and immediate UI behavior compatible.
- Each successful save also schedules an IndexedDB write in `src/offline-store.js`.
- IndexedDB stores a frozen JSON snapshot, its SHA-256 checksum (Web Crypto where available), and a coalesced outbox record in one read/write transaction. Strict transaction durability is requested where the browser supports it.
- The outbox uses one `local-state` record that points to the latest complete snapshot. Repeated local edits replace that pending snapshot instead of storing a second copy of large attachments on every keystroke/save.
- At startup, ONYX verifies the IndexedDB checksum and compares save timestamps. If IndexedDB is newer, it restores that snapshot into `localStorage`; if `localStorage` is newer, it refreshes the IndexedDB baseline and keeps any pending outbox metadata aligned.
- `navigator.storage.persist()` is requested when available. The browser may decline; this is not a guarantee against user-cleared site data, device loss, or browser storage eviction.
- The service worker precaches the offline store module with the rest of the app shell. The first visit still needs a successful online load before the app shell is available offline.

## Outbox contract

The current outbox record contains:
- stable local client identifier;
- revision identifier and save timestamp;
- schema version;
- checksum algorithm and checksum;
- `status: pending`;
- `kind: full-snapshot` and a reference to the latest snapshot.

A future sync worker must:
1. Authenticate the user and isolate each account's data on the server. The user and partner must remain separate tenants unless they explicitly choose otherwise.
2. Read the exact snapshot revision referenced by the outbox and verify its checksum before transmission.
3. Encrypt sensitive data for transport and, preferably, client-side before upload. A checksum/hash detects accidental changes; it does **not** encrypt data or provide confidentiality.
4. Use server-side revision/version checks and an explicit conflict policy. Never silently overwrite a newer server snapshot.
5. Acknowledge only the exact revision uploaded. Use `acknowledge(revision)`; if a newer local save has replaced the outbox revision, the older acknowledgement must not clear it.
6. Keep local data and the outbox until the server confirms durable receipt. Failed uploads must remain retryable and idempotent.

## Important

Cloud backup is implemented in `src/cloud-sync.js` and remains opt-in. After email login and entry of the separate encryption passphrase, the latest full snapshot is encrypted locally and uploaded to `public.onyx_encrypted_snapshots`. Subsequent saves are coalesced and uploaded after a short debounce while the page remains open and the cloud key is unlocked. If the page is reopened, enter the passphrase again to unlock syncing. A reinstall requires email login plus the same passphrase to restore. Losing the passphrase makes the cloud ciphertext unrecoverable; keep it in a password manager. If the local snapshot is newer than the server copy, OSETR asks before uploading and never silently replaces it. Cloud sync is not active until the first successful upload is confirmed. The iOS uninstall dialog still warns that local app data will be deleted; the separate cloud copy is what allows recovery.
