-- ONYX Cloud foundation only. No client sync is enabled by this migration.
-- All financial payloads must be encrypted on the device before insertion.
-- Supabase Auth owns identities; each user can access only their own rows.

create table if not exists public.onyx_encrypted_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  envelope_version integer not null default 1 check (envelope_version > 0),
  schema_version integer not null check (schema_version > 0),
  key_version integer not null default 1 check (key_version > 0),
  algorithm text not null check (algorithm = 'AES-256-GCM'),
  kdf text not null check (kdf = 'PBKDF2-SHA-256'),
  ciphertext text not null check (length(ciphertext) > 0),
  nonce text not null check (length(nonce) > 0),
  kdf_salt text not null check (length(kdf_salt) > 0),
  client_revision text not null default '',
  server_version bigint not null default 1 check (server_version > 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.onyx_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (length(device_id) between 8 and 160),
  label text not null default 'Мій пристрій' check (length(label) between 1 and 80),
  app_version text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, device_id)
);

alter table public.onyx_encrypted_snapshots enable row level security;
alter table public.onyx_devices enable row level security;

drop policy if exists "Users read own encrypted snapshot" on public.onyx_encrypted_snapshots;
create policy "Users read own encrypted snapshot" on public.onyx_encrypted_snapshots
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users insert own encrypted snapshot" on public.onyx_encrypted_snapshots;
create policy "Users insert own encrypted snapshot" on public.onyx_encrypted_snapshots
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own encrypted snapshot" on public.onyx_encrypted_snapshots;
create policy "Users update own encrypted snapshot" on public.onyx_encrypted_snapshots
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users read own devices" on public.onyx_devices;
create policy "Users read own devices" on public.onyx_devices
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users register own devices" on public.onyx_devices;
create policy "Users register own devices" on public.onyx_devices
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own devices" on public.onyx_devices;
create policy "Users update own devices" on public.onyx_devices
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users remove own devices" on public.onyx_devices;
create policy "Users remove own devices" on public.onyx_devices
  for delete to authenticated using (auth.uid() = user_id);

revoke all on public.onyx_encrypted_snapshots from anon;
revoke all on public.onyx_devices from anon;
grant select, insert, update on public.onyx_encrypted_snapshots to authenticated;
grant select, insert, update, delete on public.onyx_devices to authenticated;

comment on table public.onyx_encrypted_snapshots is
  'One client-encrypted full-state snapshot per ONYX user. Plain financial data must never be stored here.';
comment on table public.onyx_devices is
  'Per-user device registry for future multi-device sync and device revocation.';
