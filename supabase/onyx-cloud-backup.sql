-- Run once in Supabase SQL Editor. Only encrypted ciphertext is stored.
create table if not exists public.private_backups (
 user_id uuid primary key references auth.users(id) on delete cascade,
 salt text not null, iv text not null, ciphertext text not null,
 checksum text not null, saved_at bigint not null, revision text not null,
 updated_at timestamptz not null default now()
);
alter table public.private_backups enable row level security;
revoke all on public.private_backups from anon;
grant select,insert,update,delete on public.private_backups to authenticated;
drop policy if exists "Users manage only their own encrypted ONYX backup" on public.private_backups;
create policy "Users manage only their own encrypted ONYX backup"
on public.private_backups for all to authenticated
using (auth.uid()=user_id) with check (auth.uid()=user_id);
create or replace function public.onyx_touch_backup_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end; $$;
drop trigger if exists onyx_backup_updated_at on public.private_backups;
create trigger onyx_backup_updated_at before update on public.private_backups
for each row execute function public.onyx_touch_backup_updated_at();
