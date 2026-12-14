-- Fixes from the bug hunt (14 Dec 2026).

-- 1. Editing a monthly debt keeps its due date (so an overdue month stays overdue).
--    The date is only worked out again when the repeat day itself changes, or there was no date yet.
create or replace function update_debt(
  p_debt_id uuid, p_title text, p_due_date date, p_contact_name text, p_contact_phone text,
  p_repeat_day smallint default null, p_remind_days smallint default null, p_contact_email text default null, p_currency text default null
) returns void language plpgsql security invoker set search_path = public as $$
declare v_contact uuid; v_due date := p_due_date; v_old debts%rowtype;
begin
  if btrim(coalesce(p_contact_name, '')) = '' then raise exception 'common.nameRequired'; end if;
  select * into v_old from debts where id = p_debt_id;
  if v_old.id is null then raise exception 'debt not found'; end if;
  if v_due is null and p_repeat_day is not null then
    v_due := case when v_old.repeat_day is not distinct from p_repeat_day and v_old.due_date is not null
      then v_old.due_date else next_repeat_date(current_date, p_repeat_day) end;
  end if;
  update debts set title = coalesce(p_title, ''), due_date = v_due, repeat_day = p_repeat_day, remind_days = p_remind_days,
    currency = coalesce(upper(p_currency), currency)
  where id = p_debt_id returning contact_id into v_contact;
  if v_contact is null then raise exception 'debt not found'; end if;
  update contacts set name = btrim(p_contact_name), phone = nullif(btrim(coalesce(p_contact_phone, '')), ''),
    email = nullif(lower(btrim(coalesce(p_contact_email, ''))), '')
  where id = v_contact;
end $$;

-- 2. A payment on a monthly debt moves the due date at most one month past the next upcoming due day.
--    Before, every payment pushed it a month, so two small payments jumped two months ahead.
--    An overdue debt still catches up one month per payment.
create or replace function record_payment(p_debt_id uuid, p_amount bigint, p_method text default 'cash', p_note text default null, p_method_detail text default null)
returns bigint language plpgsql security invoker set search_path = public as $$
declare v_balance bigint; v_debt debts%rowtype;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select balance into v_balance from debt_balances where id = p_debt_id;
  if v_balance is null then raise exception 'debt not found'; end if;
  insert into transactions (debt_id, kind, amount, method, method_detail, note, created_by)
  values (p_debt_id, 'payment', p_amount, p_method, case when p_method = 'other' then nullif(trim(coalesce(p_method_detail, '')), '') end, p_note, auth.uid());
  v_balance := v_balance - p_amount;
  select * into v_debt from debts where id = p_debt_id;
  update debts set
    status = case when v_balance <= 0 then 'paid'::debt_status else 'open'::debt_status end,
    due_date = case when v_debt.repeat_day is not null and v_balance > 0
        and (v_debt.due_date is null or v_debt.due_date <= next_repeat_date(current_date, v_debt.repeat_day))
      then day_in_month((coalesce(v_debt.due_date, current_date) + interval '1 month')::date, v_debt.repeat_day)
      else due_date end
  where id = p_debt_id and status <> 'cancelled';
  return v_balance;
end $$;

-- 3. History can only be added to (and undone with a new entry). Nobody edits or deletes entries directly.
--    Deleting a whole debt or customer still removes its history.
drop policy if exists "editors change transactions" on transactions;
drop policy if exists "editors delete transactions" on transactions;

-- 4. A debt's customer must belong to the same account.
create or replace function debt_contact_same_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from contacts c where c.id = new.contact_id and c.account_id = new.account_id) then
    raise exception 'contact not in this account';
  end if;
  return new;
end $$;
drop trigger if exists debts_contact_same_account on debts;
create trigger debts_contact_same_account before insert or update of contact_id, account_id on debts
  for each row execute function debt_contact_same_account();

-- 5. Names can't be blank, and one entry is at most 99,999,999.99.
alter table contacts add constraint contacts_name_not_blank check (btrim(name) <> '');
alter table accounts add constraint accounts_name_not_blank check (btrim(name) <> '');
alter table transactions add constraint transactions_amount_max check (abs(amount) <= 9999999999);

create or replace function add_debt(
  p_account_id uuid, p_contact_name text, p_contact_phone text, p_direction debt_direction, p_title text, p_amount bigint,
  p_due_date date default null, p_contact_id uuid default null, p_repeat_day smallint default null, p_remind_days smallint default null,
  p_contact_email text default null, p_currency text default null
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_contact uuid := p_contact_id;
  v_debt uuid;
  v_due date := p_due_date;
begin
  if p_amount is null or p_amount < 0 then raise exception 'amount must be positive'; end if;
  if v_contact is null and btrim(coalesce(p_contact_name, '')) = '' then raise exception 'common.nameRequired'; end if;
  if v_due is null and p_repeat_day is not null then v_due := next_repeat_date(current_date, p_repeat_day); end if;
  if v_contact is null then
    insert into contacts (account_id, name, phone, email)
    values (p_account_id, btrim(p_contact_name), nullif(btrim(coalesce(p_contact_phone, '')), ''), nullif(lower(btrim(coalesce(p_contact_email, ''))), ''))
    returning id into v_contact;
  end if;
  insert into debts (account_id, contact_id, direction, title, currency, due_date, repeat_day, remind_days)
  select p_account_id, v_contact, p_direction, coalesce(p_title, ''), coalesce(upper(p_currency), 'ILS'), v_due, p_repeat_day, p_remind_days
  from accounts a where a.id = p_account_id
  returning id into v_debt;
  if v_debt is null then raise exception 'account not found'; end if;
  if p_amount > 0 then
    insert into transactions (debt_id, kind, amount, created_by) values (v_debt, 'charge', p_amount, auth.uid());
  end if;
  return v_debt;
end $$;

-- 6. Deleting a user who owns a shared account hands the account to another member (staff first)
--    instead of leaving it with nobody who can manage it.
create or replace function admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'not_yourself'; end if;
  update account_members m set role = 'owner'
  from (
    select distinct on (o.account_id) o.account_id, o.user_id
    from account_members me
    join account_members o on o.account_id = me.account_id and o.user_id <> p_user
    where me.user_id = p_user and me.role = 'owner'
      and not exists (select 1 from account_members x where x.account_id = me.account_id and x.role = 'owner' and x.user_id <> p_user)
    order by o.account_id, (o.role::text = 'staff') desc, o.user_id
  ) heir
  where m.account_id = heir.account_id and m.user_id = heir.user_id;
  delete from accounts a
  where exists (select 1 from account_members m where m.account_id = a.id and m.user_id = p_user)
    and not exists (select 1 from account_members m where m.account_id = a.id and m.user_id <> p_user);
  update transactions set created_by = null where created_by = p_user;
  delete from auth.users where id = p_user;
end $$;

-- 7. A phone's push token belongs to whoever signed in on it last, so notifications follow the person using the phone.
create or replace function register_device(p_token text, p_platform text, p_locale text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_suspended() then raise exception 'not allowed'; end if;
  delete from devices where push_token = p_token and user_id <> auth.uid();
  insert into devices (user_id, push_token, platform, locale, updated_at)
  values (auth.uid(), p_token, p_platform, p_locale, now())
  on conflict (push_token) do update set platform = excluded.platform, locale = excluded.locale, updated_at = now();
end $$;
revoke execute on function register_device(text, text, text) from public, anon;
grant execute on function register_device(text, text, text) to authenticated;

-- 8. Security advisor: fixed search_path on the remaining helpers.
alter function day_in_month(date, integer) set search_path = public;
alter function next_repeat_date(date, integer) set search_path = public;
alter function accept_invites() set search_path = public;
