-- One Monobank statement API request per user token per 60 seconds.
alter table public.bank_provider_connections
  add column if not exists last_statement_request_at timestamptz;

create or replace function public.claim_monobank_statement_slot(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  claimed boolean;
begin
  update public.bank_provider_connections
     set last_statement_request_at = clock_timestamp()
   where user_id = p_user_id
     and provider_id = 'monobank'
     and (
       last_statement_request_at is null
       or last_statement_request_at <= clock_timestamp() - interval '60 seconds'
     )
  returning true into claimed;
  return coalesce(claimed, false);
end;
$$;

revoke all on function public.claim_monobank_statement_slot(uuid) from public, anon, authenticated;
grant execute on function public.claim_monobank_statement_slot(uuid) to service_role;
