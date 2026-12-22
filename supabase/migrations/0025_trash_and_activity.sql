-- 1. Deleting moves to the trash. A debt or customer can be put back for 30 days, then it is removed for good.
-- 2. Activity: who added, paid, undid, edited, deleted or restored what, and who joined or left.

-- ---------- Trash ----------
alter table contacts add column if not exists deleted_at timestamptz;
alter table contacts add column if not exists deleted_by uuid references auth.users(id) on delete set null;
alter table debts add column if not exists deleted_at timestamptz;
alter table debts add column if not exists deleted_by uuid references auth.users(id) on delete set null;
create index if not exists debts_deleted_idx on debts (deleted_at) where deleted_at is not null;
create index if not exists contacts_deleted_idx on contacts (deleted_at) where deleted_at is not null;
create index if not exists debts_deleted_by_idx on debts (deleted_by) where deleted_by is not null;
create index if not exists contacts_deleted_by_idx on contacts (deleted_by) where deleted_by is not null;

-- What is in the trash is not in any list, total, chart or export. Its entries follow, because they are read through their debt.
drop policy if exists "members read contacts" on contacts;
create policy "members read contacts" on contacts for select to authenticated
  using (deleted_at is null and account_id in (select private.my_account_ids()));
drop policy if exists "members read debts" on debts;
create policy "members read debts" on debts for select to authenticated
  using (deleted_at is null and account_id in (select private.my_account_ids()));

-- The balances leave the trash out as well, for the parts that run past these rules (reminders, admin).
drop view if exists contact_balances;
drop view if exists debt_balances;
create view debt_balances with (security_invoker = true) as
select d.*,
  coalesce(sum(case t.kind when 'charge' then t.amount when 'payment' then -t.amount else t.amount end), 0) as balance
from debts d
left join transactions t on t.debt_id = d.id
where d.deleted_at is null
group by d.id;
create view contact_balances with (security_invoker = true) as
select c.id, c.account_id, c.name, c.phone,
  coalesce(sum(b.balance) filter (where b.status = 'open'), 0) as balance,
  count(b.id) filter (where b.status = 'open') as open_debts,
  min(b.due_date) filter (where b.status = 'open') as next_due
from contacts c
left join debt_balances b on b.contact_id = c.id
where c.deleted_at is null
group by c.id;
revoke all on debt_balances, contact_balances from anon, authenticated;
grant select on debt_balances, contact_balances to authenticated, service_role;

-- ---------- Activity ----------
create table if not exists activity (
  id bigint generated always as identity primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('debt_deleted', 'debt_restored', 'customer_deleted', 'customer_restored', 'trash_emptied', 'edited', 'joined', 'left', 'role')),
  -- kept as plain ids, so the line stays after the thing itself is gone
  debt_id uuid,
  contact_id uuid,
  -- the customer's name, or the person's email, as it was then
  subject text not null default '',
  details jsonb not null default '{}',
  at timestamptz not null default now()
);
create index if not exists activity_account_idx on activity (account_id, at desc);
create index if not exists activity_user_idx on activity (user_id);
-- No policies: written by the functions here, read through account_activity().
alter table activity enable row level security;
revoke all on activity from anon, authenticated;

create or replace function private.log(p_account uuid, p_action text, p_subject text, p_debt uuid default null, p_contact uuid default null, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.activity (account_id, user_id, action, subject, debt_id, contact_id, details)
  values (p_account, auth.uid(), p_action, coalesce(p_subject, ''), p_debt, p_contact, p_details);
$$;

-- ---------- Delete and put back ----------
-- The customer, for someone who may change them, locked together with their debts (always debts first, so two people never wait on each other).
create or replace function private.lock_contact(p_contact_id uuid) returns public.contacts
language plpgsql security definer set search_path = '' as $$
declare v_account uuid; v_contact public.contacts%rowtype;
begin
  select c.account_id into v_account from public.contacts c where c.id = p_contact_id;
  if v_account is null or not public.is_member(v_account) then raise exception 'debt.gone'; end if;
  if not public.can_edit(v_account) then raise exception 'not allowed'; end if;
  perform 1 from public.debts d where d.contact_id = p_contact_id order by d.id for update;
  select * into v_contact from public.contacts c where c.id = p_contact_id for update;
  if v_contact.id is null then raise exception 'debt.gone'; end if;
  return v_contact;
end $$;

create or replace function trash_debt(p_debt_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_debt public.debts%rowtype; v_name text;
begin
  v_debt := private.lock_debt(p_debt_id);
  if v_debt.deleted_at is not null then return; end if;
  update public.debts set deleted_at = now(), deleted_by = auth.uid() where id = p_debt_id;
  select c.name into v_name from public.contacts c where c.id = v_debt.contact_id;
  perform private.log(v_debt.account_id, 'debt_deleted', v_name, p_debt_id, v_debt.contact_id,
    jsonb_build_object('amount', private.balance_of(p_debt_id), 'currency', v_debt.currency, 'title', v_debt.title));
end $$;

create or replace function trash_contact(p_contact_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_contact public.contacts%rowtype; v_count int;
begin
  v_contact := private.lock_contact(p_contact_id);
  if v_contact.deleted_at is not null then return; end if;
  -- The same moment on the customer and their debts, so putting the customer back brings back exactly these.
  update public.contacts set deleted_at = now(), deleted_by = auth.uid() where id = p_contact_id;
  update public.debts set deleted_at = now(), deleted_by = auth.uid() where contact_id = p_contact_id and deleted_at is null;
  get diagnostics v_count = row_count;
  perform private.log(v_contact.account_id, 'customer_deleted', v_contact.name, null, p_contact_id, jsonb_build_object('debts', v_count));
end $$;

create or replace function restore_debt(p_debt_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_debt public.debts%rowtype; v_name text;
begin
  v_debt := private.lock_debt(p_debt_id);
  if v_debt.deleted_at is null then return; end if;
  update public.contacts set deleted_at = null, deleted_by = null where id = v_debt.contact_id returning name into v_name;
  update public.debts set deleted_at = null, deleted_by = null where id = p_debt_id;
  perform private.log(v_debt.account_id, 'debt_restored', v_name, p_debt_id, v_debt.contact_id);
end $$;

create or replace function restore_contact(p_contact_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_contact public.contacts%rowtype;
begin
  v_contact := private.lock_contact(p_contact_id);
  if v_contact.deleted_at is null then return; end if;
  update public.debts set deleted_at = null, deleted_by = null where contact_id = p_contact_id and deleted_at = v_contact.deleted_at;
  update public.contacts set deleted_at = null, deleted_by = null where id = p_contact_id;
  perform private.log(v_contact.account_id, 'customer_restored', v_contact.name, null, p_contact_id);
end $$;

-- What can be put back: deleted customers, and debts that were deleted on their own.
create or replace function list_trash(p_account_id uuid)
returns table (kind text, id uuid, name text, title text, currency text, balance bigint, debts int, deleted_at timestamptz, deleted_by text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_account_id) then raise exception 'not allowed'; end if;
  return query
    select 'customer'::text, c.id, c.name, ''::text, null::text, null::bigint,
      (select count(*)::int from public.debts d where d.contact_id = c.id and d.deleted_at = c.deleted_at), c.deleted_at, u.email::text
    from public.contacts c left join auth.users u on u.id = c.deleted_by
    where c.account_id = p_account_id and c.deleted_at is not null
    union all
    select 'debt'::text, d.id, c.name, d.title, d.currency::text, private.balance_of(d.id), 1, d.deleted_at, u.email::text
    from public.debts d join public.contacts c on c.id = d.contact_id left join auth.users u on u.id = d.deleted_by
    where d.account_id = p_account_id and d.deleted_at is not null and d.deleted_at is distinct from c.deleted_at
    order by 8 desc;
end $$;

-- The owner can empty the trash right away, for example when a customer asks for their details to be removed.
create or replace function empty_trash(p_account_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int; v_more int;
begin
  if not public.is_owner(p_account_id) then raise exception 'not allowed'; end if;
  delete from public.contacts c where c.account_id = p_account_id and c.deleted_at is not null;
  get diagnostics v_count = row_count;
  delete from public.debts d where d.account_id = p_account_id and d.deleted_at is not null;
  get diagnostics v_more = row_count;
  if v_count + v_more > 0 then perform private.log(p_account_id, 'trash_emptied', '', null, null, jsonb_build_object('count', v_count + v_more)); end if;
  return v_count + v_more;
end $$;

create or replace function private.purge_old_trash() returns void
language sql security definer set search_path = '' as $$
  delete from public.contacts where deleted_at < now() - interval '30 days';
  delete from public.debts where deleted_at < now() - interval '30 days';
$$;
select cron.unschedule('dyonee-purge-trash') where exists (select 1 from cron.job where jobname = 'dyonee-purge-trash');
select cron.schedule('dyonee-purge-trash', '20 1 * * *', $$ select private.purge_old_trash(); $$);

-- Photo files whose customer is gone. SQL may not delete files, so the nightly Edge Function asks for this list and removes them.
create or replace function orphan_photos() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'contact-photos' and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.contacts c where c.photo_path = o.name)
  limit 500;
$$;
revoke all on function orphan_photos() from public, anon, authenticated;
grant execute on function orphan_photos() to service_role;

-- Apps that are already installed delete the row itself. For them, too, that now means "move to trash".
-- Removing a whole account, emptying the trash and the nightly clean-up run as the database owner and really delete.
create or replace function private.delete_means_trash() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return old; end if;
  if tg_table_name = 'debts' then perform public.trash_debt(old.id); else perform public.trash_contact(old.id); end if;
  return null;
end $$;
drop trigger if exists debts_delete_means_trash on debts;
create trigger debts_delete_means_trash before delete on debts for each row execute function private.delete_means_trash();
drop trigger if exists contacts_delete_means_trash on contacts;
create trigger contacts_delete_means_trash before delete on contacts for each row execute function private.delete_means_trash();

-- Something in the trash can't be paid, added to or edited until it is put back.
create or replace function private.no_entries_in_trash() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.debts d where d.id = new.debt_id and d.deleted_at is not null) then raise exception 'debt.inTrash'; end if;
  return new;
end $$;
drop trigger if exists transactions_not_in_trash on transactions;
create trigger transactions_not_in_trash before insert on transactions for each row execute function private.no_entries_in_trash();

-- A debt for a customer who is in the trash brings nothing back by accident.
create or replace function debt_contact_same_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.contacts c where c.id = new.contact_id and c.account_id = new.account_id and (c.deleted_at is null or tg_op = 'UPDATE')) then
    raise exception 'contact not in this account';
  end if;
  return new;
end $$;

-- ---------- Edits are written down too ----------
create or replace function update_debt(
  p_debt_id uuid, p_title text, p_due_date date, p_contact_name text, p_contact_phone text,
  p_repeat_day smallint default null, p_remind_days smallint default null, p_contact_email text default null, p_currency text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old public.debts%rowtype; v_new public.debts%rowtype;
  c_old public.contacts%rowtype; c_new public.contacts%rowtype;
  v_due date := p_due_date;
  v_fields text[];
begin
  if btrim(coalesce(p_contact_name, '')) = '' then raise exception 'common.nameRequired'; end if;
  v_old := private.lock_debt(p_debt_id);
  if v_old.deleted_at is not null then raise exception 'debt.inTrash'; end if;
  if v_due is null and p_repeat_day is not null then
    v_due := case when v_old.repeat_day is not distinct from p_repeat_day and v_old.due_date is not null
      then v_old.due_date else public.next_repeat_date(public.today_local(), p_repeat_day) end;
  end if;
  select * into c_old from public.contacts c where c.id = v_old.contact_id for update;
  update public.debts set title = btrim(coalesce(p_title, '')), due_date = v_due, repeat_day = p_repeat_day, remind_days = p_remind_days,
    currency = coalesce(upper(p_currency), currency)
  where id = p_debt_id returning * into v_new;
  update public.contacts set name = btrim(p_contact_name), phone = nullif(btrim(coalesce(p_contact_phone, '')), ''),
    email = nullif(lower(btrim(coalesce(p_contact_email, ''))), '')
  where id = v_old.contact_id returning * into c_new;
  v_fields := array_remove(array[
    case when c_new.name <> c_old.name then 'name' end,
    case when c_new.phone is distinct from c_old.phone then 'phone' end,
    case when c_new.email is distinct from c_old.email then 'email' end,
    case when v_new.title <> v_old.title then 'title' end,
    case when v_new.currency <> v_old.currency then 'currency' end,
    case when v_new.due_date is distinct from v_old.due_date or v_new.repeat_day is distinct from v_old.repeat_day then 'due' end,
    case when v_new.remind_days is distinct from v_old.remind_days then 'remind' end], null);
  if cardinality(v_fields) > 0 then
    perform private.log(v_old.account_id, 'edited', c_new.name, p_debt_id, v_old.contact_id, jsonb_strip_nulls(jsonb_build_object('fields', to_jsonb(v_fields),
      'oldName', case when 'name' = any (v_fields) then c_old.name end,
      'oldDue', case when 'due' = any (v_fields) then v_old.due_date end, 'newDue', case when 'due' = any (v_fields) then v_new.due_date end,
      'oldCurrency', case when 'currency' = any (v_fields) then v_old.currency end, 'newCurrency', case when 'currency' = any (v_fields) then v_new.currency end)));
  end if;
end $$;

-- People who join, leave, or get other rights. The person who opens an account is not news.
create or replace function private.log_members() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_account uuid := coalesce(new.account_id, old.account_id); v_email text;
begin
  -- The account itself is being removed.
  if not exists (select 1 from public.accounts a where a.id = v_account) then return null; end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.account_members m where m.account_id = v_account and m.user_id <> new.user_id) then return null; end if;
  select u.email into v_email from auth.users u where u.id = coalesce(new.user_id, old.user_id);
  if v_email is null then return null; end if; -- the user was removed from Dyonee
  if tg_op = 'INSERT' then perform private.log(v_account, 'joined', v_email, null, null, jsonb_build_object('role', new.role));
  elsif tg_op = 'DELETE' then perform private.log(v_account, 'left', v_email);
  elsif new.role is distinct from old.role then perform private.log(v_account, 'role', v_email, null, null, jsonb_build_object('role', new.role));
  end if;
  return null;
end $$;
drop trigger if exists account_members_log on account_members;
create trigger account_members_log after insert or delete or update of role on account_members for each row execute function private.log_members();

-- Everything that happened in an account, newest first: money entries together with the lines above.
-- "with ties": entries saved in one go share a moment. They always come together, so the next page (before the last moment) skips none.
create or replace function account_activity(p_account_id uuid, p_before timestamptz default null, p_limit int default 50)
returns table (at timestamptz, who text, is_me boolean, action text, subject text, amount bigint, currency text, details jsonb, debt_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare v_before timestamptz := coalesce(p_before, now() + interval '1 day'); v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  if not public.is_member(p_account_id) then raise exception 'not allowed'; end if;
  return query
  select x.at, u.email::text, x.user_id is not distinct from auth.uid(), x.action, x.subject, x.amount, x.currency, x.details,
    (select d.id from public.debts d where d.id = x.debt_id and d.deleted_at is null)
  from (
    (select t.recorded_at as at, t.created_by as user_id,
      case when t.reverses is not null then 'undo' when t.kind = 'payment' then 'payment' else 'charge' end as action,
      c.name as subject, abs(t.amount) as amount, d.currency::text as currency,
      jsonb_strip_nulls(jsonb_build_object('note', t.note, 'method', t.method, 'undoOf', o.kind,
        'on', case when abs(extract(epoch from t.recorded_at - t.occurred_at)) > 43200 then t.occurred_at end)) as details,
      d.id as debt_id
    from public.debts d join public.transactions t on t.debt_id = d.id join public.contacts c on c.id = d.contact_id
    left join public.transactions o on o.id = t.reverses
    where d.account_id = p_account_id and t.recorded_at < v_before
    order by t.recorded_at desc fetch first (v_limit) rows with ties)
    union all
    (select a.at, a.user_id, a.action, a.subject, (a.details ->> 'amount')::bigint, a.details ->> 'currency', a.details, a.debt_id
    from public.activity a where a.account_id = p_account_id and a.at < v_before
    order by a.at desc fetch first (v_limit) rows with ties)
  ) x left join auth.users u on u.id = x.user_id
  order by x.at desc fetch first (v_limit) rows with ties;
end $$;

-- ---------- Admin: the trash is not counted, and deleting there goes to the trash as well ----------
create or replace function admin_account_debts(p_account uuid)
returns table (
  id uuid, contact_name text, contact_phone text, direction text, title text, currency text,
  due_date date, status text, balance numeric, created_at timestamptz
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
    select d.id, c.name, c.phone, d.direction::text, d.title, d.currency::text, d.due_date, d.status::text,
      coalesce(sum(case t.kind when 'charge' then t.amount when 'payment' then -t.amount else t.amount end), 0)::numeric,
      d.created_at
    from debts d
    join contacts c on c.id = d.contact_id
    left join transactions t on t.debt_id = d.id
    where d.account_id = p_account and d.deleted_at is null
    group by d.id, c.name, c.phone
    order by (d.status = 'open') desc, d.created_at desc;
end $$;

create or replace function admin_account_contacts(p_account uuid)
returns table (id uuid, name text, phone text, email text, debts int, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
    select c.id, c.name, c.phone, c.email, (select count(*)::int from debts d where d.contact_id = c.id and d.deleted_at is null), c.created_at
    from contacts c where c.account_id = p_account and c.deleted_at is null
    order by c.name;
end $$;

create or replace function admin_accounts()
returns table (
  id uuid, kind text, name text, currency text, created_at timestamptz,
  owner_emails text, members int, invites int, customers int, debts int, open_debts int
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
  select a.id, a.kind::text, a.name, a.currency::text, a.created_at,
    coalesce((select string_agg(u.email::text, ', ' order by u.email)
              from account_members m join auth.users u on u.id = m.user_id
              where m.account_id = a.id and m.role::text = 'owner'), ''),
    (select count(*)::int from account_members m where m.account_id = a.id),
    (select count(*)::int from account_invites i where i.account_id = a.id),
    (select count(*)::int from contacts c where c.account_id = a.id and c.deleted_at is null),
    (select count(*)::int from debts d where d.account_id = a.id and d.deleted_at is null),
    (select count(*)::int from debts d where d.account_id = a.id and d.deleted_at is null and d.status = 'open')
  from accounts a
  order by a.created_at desc;
end $$;

create or replace function admin_users()
returns table (
  id uuid, email text, provider text, created_at timestamptz, last_sign_in_at timestamptz,
  confirmed boolean, suspended boolean, is_admin boolean,
  accounts int, customers int, debts int, open_debts int
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
  select u.id, u.email::text, coalesce(u.raw_app_meta_data->>'provider', 'email'), u.created_at, u.last_sign_in_at,
    u.email_confirmed_at is not null, coalesce(u.banned_until > now(), false), exists (select 1 from admins a where a.email = lower(u.email)),
    (select count(*)::int from account_members m where m.user_id = u.id),
    (select count(*)::int from contacts c join account_members m on m.account_id = c.account_id where m.user_id = u.id and c.deleted_at is null),
    (select count(*)::int from debts d join account_members m on m.account_id = d.account_id where m.user_id = u.id and d.deleted_at is null),
    (select count(*)::int from debts d join account_members m on m.account_id = d.account_id where m.user_id = u.id and d.deleted_at is null and d.status = 'open')
  from auth.users u
  order by u.created_at desc;
end $$;

create or replace function admin_delete_debt(p_debt uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_debt debts%rowtype;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  update debts set deleted_at = now(), deleted_by = auth.uid() where id = p_debt and deleted_at is null returning * into v_debt;
  if v_debt.id is null then return; end if;
  perform private.log(v_debt.account_id, 'debt_deleted', (select c.name from contacts c where c.id = v_debt.contact_id), v_debt.id, v_debt.contact_id,
    jsonb_build_object('amount', private.balance_of(v_debt.id), 'currency', v_debt.currency, 'title', v_debt.title));
end $$;

revoke all on function
  private.log(uuid, text, text, uuid, uuid, jsonb), private.purge_old_trash(), private.delete_means_trash(), private.lock_contact(uuid),
  private.no_entries_in_trash(), private.log_members()
from public, anon, authenticated;
revoke all on function
  trash_debt(uuid), trash_contact(uuid), restore_debt(uuid), restore_contact(uuid), list_trash(uuid), empty_trash(uuid),
  account_activity(uuid, timestamptz, int)
from public, anon;
grant execute on function
  trash_debt(uuid), trash_contact(uuid), restore_debt(uuid), restore_contact(uuid), list_trash(uuid), empty_trash(uuid),
  account_activity(uuid, timestamptz, int)
to authenticated;
