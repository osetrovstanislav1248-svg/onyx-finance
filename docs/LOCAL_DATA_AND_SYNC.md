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

There is currently **no cloud endpoint, account login, encryption key management, or automatic upload**. The outbox is local preparation only. Do not add background network transmission until a backend, authentication, key recovery, data isolation, and conflict-resolution design are implemented and tested.
