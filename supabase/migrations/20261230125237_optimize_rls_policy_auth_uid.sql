-- Cache auth.uid() once per statement in RLS policies instead of per row.
-- Access remains limited to the authenticated owner of each row.
drop policy if exists "Users read own devices" on public.onyx_devices;
create policy "Users read own devices" on public.onyx_devices
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users register own devices" on public.onyx_devices;
create policy "Users register own devices" on public.onyx_devices
for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users remove own devices" on public.onyx_devices;
create policy "Users remove own devices" on public.onyx_devices
for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users update own devices" on public.onyx_devices;
create policy "Users update own devices" on public.onyx_devices
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users insert own encrypted snapshot" on public.onyx_encrypted_snapshots;
create policy "Users insert own encrypted snapshot" on public.onyx_encrypted_snapshots
for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own encrypted snapshot" on public.onyx_encrypted_snapshots;
create policy "Users read own encrypted snapshot" on public.onyx_encrypted_snapshots
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users update own encrypted snapshot" on public.onyx_encrypted_snapshots;
create policy "Users update own encrypted snapshot" on public.onyx_encrypted_snapshots
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
