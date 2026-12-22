-- The same people can see and change the same things as before; this only makes the rules fast and closes unused doors.
-- Before, every row asked "is this person a member?" again. With 60,000 entries one page took 11 seconds,
-- and Supabase stops a request after 8. Now the list of my accounts is worked out once per request.

-- 1. My accounts, worked out once. They live in "private", so they can't be called through the API.
create or replace function private.my_account_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.account_id from public.account_members m
  where m.user_id = (select auth.uid()) and not (select public.is_suspended());
$$;
create or replace function private.my_editable_account_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.account_id from public.account_members m
  where m.user_id = (select auth.uid()) and m.role::text in ('owner', 'staff') and not (select public.is_suspended());
$$;
revoke all on function private.my_account_ids(), private.my_editable_account_ids() from public, anon;
grant execute on function private.my_account_ids(), private.my_editable_account_ids() to authenticated;

-- 2. The rules, for signed-in people only.
drop policy if exists "members read account" on accounts;
drop policy if exists "owner updates account" on accounts;
create policy "members read account" on accounts for select to authenticated using (id in (select private.my_account_ids()));
create policy "owner updates account" on accounts for update to authenticated using (is_owner(id)) with check (is_owner(id));

drop policy if exists "own memberships" on account_members;
create policy "own memberships" on account_members for select to authenticated
  using (user_id = (select auth.uid()) and not (select is_suspended()));

drop policy if exists "members read contacts" on contacts;
drop policy if exists "editors add contacts" on contacts;
drop policy if exists "editors change contacts" on contacts;
drop policy if exists "editors delete contacts" on contacts;
create policy "members read contacts" on contacts for select to authenticated using (account_id in (select private.my_account_ids()));
create policy "editors add contacts" on contacts for insert to authenticated with check (account_id in (select private.my_editable_account_ids()));
create policy "editors change contacts" on contacts for update to authenticated
  using (account_id in (select private.my_editable_account_ids())) with check (account_id in (select private.my_editable_account_ids()));
create policy "editors delete contacts" on contacts for delete to authenticated using (account_id in (select private.my_editable_account_ids()));

drop policy if exists "members read debts" on debts;
drop policy if exists "editors add debts" on debts;
drop policy if exists "editors change debts" on debts;
drop policy if exists "editors delete debts" on debts;
create policy "members read debts" on debts for select to authenticated using (account_id in (select private.my_account_ids()));
create policy "editors add debts" on debts for insert to authenticated with check (account_id in (select private.my_editable_account_ids()));
create policy "editors change debts" on debts for update to authenticated
  using (account_id in (select private.my_editable_account_ids())) with check (account_id in (select private.my_editable_account_ids()));
create policy "editors delete debts" on debts for delete to authenticated using (account_id in (select private.my_editable_account_ids()));

-- An entry or a reminder can be read by whoever can read its debt.
drop policy if exists "members read transactions" on transactions;
drop policy if exists "editors add transactions" on transactions;
create policy "members read transactions" on transactions for select to authenticated using (debt_id in (select d.id from debts d));
create policy "editors add transactions" on transactions for insert to authenticated
  with check (debt_id in (select d.id from debts d where d.account_id in (select private.my_editable_account_ids())));

drop policy if exists "members read reminders" on reminders;
drop policy if exists "editors manage reminders" on reminders;
create policy "members read reminders" on reminders for select to authenticated using (debt_id in (select d.id from debts d));

drop policy if exists "own devices" on devices;
create policy "own devices" on devices for all to authenticated
  using (user_id = (select auth.uid()) and not (select is_suspended())) with check (user_id = (select auth.uid()) and not (select is_suspended()));
drop policy if exists "own backup settings" on backup_settings;
create policy "own backup settings" on backup_settings for all to authenticated
  using (user_id = (select auth.uid()) and not (select is_suspended())) with check (user_id = (select auth.uid()) and not (select is_suspended()));

-- 3. Indexes for the links between tables that had none (from Supabase's performance advisor).
create index if not exists account_members_user_id_idx on account_members (user_id);
create index if not exists debts_contact_id_idx on debts (contact_id);
create index if not exists transactions_created_by_idx on transactions (created_by);
create index if not exists devices_user_id_idx on devices (user_id);
create index if not exists reminders_debt_id_idx on reminders (debt_id);
create index if not exists account_invites_invited_by_idx on account_invites (invited_by);
create index if not exists account_invites_email_idx on account_invites (email);

-- 4. Someone who is not signed in has no business in any of these tables or functions, and nobody needs to empty a table.
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke all on admins, account_invites from authenticated;
revoke insert, update, delete on account_members from authenticated;
revoke execute on all functions in schema public from public, anon;
-- "from public" also took it from signed-in people for the older functions that relied on it.
grant execute on function
  create_account(account_kind, text, text), is_member(uuid), is_suspended(), photo_account(text), accept_invites(),
  add_debt(uuid, text, text, debt_direction, text, bigint, date, uuid, smallint, smallint, text, text),
  record_payment(uuid, bigint, text, text, text), add_charge(uuid, bigint, text), undo_transaction(uuid),
  update_debt(uuid, text, date, text, text, smallint, smallint, text, text),
  day_in_month(date, int), next_repeat_date(date, int)
to authenticated;
revoke execute on function debt_contact_same_account() from authenticated;
-- The same for tables and functions added later: open them to visitors on purpose, not by default.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges revoke execute on functions from public; -- Postgres only allows this one for all schemas at once
