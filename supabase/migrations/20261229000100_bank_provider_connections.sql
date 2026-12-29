-- Server-only vault for a user's read-only Monobank personal API token.
-- Tokens and account identifiers are encrypted by the Edge Function before insertion.
create table if not exists public.bank_provider_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_id text not null check (provider_id in ('monobank')),
  encrypted_payload text not null check (length(encrypted_payload) > 0),
  nonce text not null check (length(nonce) > 0),
  key_version integer not null default 1 check (key_version > 0),
  account_count integer not null default 0 check (account_count >= 0),
  last_validated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider_id)
);
alter table public.bank_provider_connections enable row level security;
-- Deliberately no policies: clients cannot read or write provider credentials.
revoke all on public.bank_provider_connections from anon, authenticated;
grant all on public.bank_provider_connections to service_role;
comment on table public.bank_provider_connections is
  'Encrypted provider credentials and account identifiers. Service-role Edge Functions only; never expose rows to browser clients.';
