-- Each debt has its own currency (ILS by default), picked when it is added and changeable later.
-- Payments on a debt are in that debt's currency. Totals are shown per currency, never converted.
alter table debts drop constraint if exists debts_currency_check;
alter table debts add constraint debts_currency_check check (currency in ('ILS', 'USD', 'EUR', 'GBP', 'JOD'));

drop function if exists add_debt(uuid, text, text, debt_direction, text, bigint, date, uuid, smallint, smallint, text);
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
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if v_due is null and p_repeat_day is not null then v_due := next_repeat_date(current_date, p_repeat_day); end if;
  if v_contact is null then
    insert into contacts (account_id, name, phone, email)
    values (p_account_id, trim(p_contact_name), nullif(trim(coalesce(p_contact_phone, '')), ''), nullif(lower(trim(coalesce(p_contact_email, ''))), ''))
    returning id into v_contact;
  end if;
  insert into debts (account_id, contact_id, direction, title, currency, due_date, repeat_day, remind_days)
  select p_account_id, v_contact, p_direction, coalesce(p_title, ''), coalesce(upper(p_currency), 'ILS'), v_due, p_repeat_day, p_remind_days
  from accounts a where a.id = p_account_id
  returning id into v_debt;
  if v_debt is null then raise exception 'account not found'; end if;
  insert into transactions (debt_id, kind, amount, created_by) values (v_debt, 'charge', p_amount, auth.uid());
  return v_debt;
end $$;

drop function if exists update_debt(uuid, text, date, text, text, smallint, smallint, text);
create or replace function update_debt(
  p_debt_id uuid, p_title text, p_due_date date, p_contact_name text, p_contact_phone text,
  p_repeat_day smallint default null, p_remind_days smallint default null, p_contact_email text default null,
  p_currency text default null
) returns void language plpgsql security invoker set search_path = public as $$
declare v_contact uuid; v_due date := p_due_date;
begin
  if v_due is null and p_repeat_day is not null then v_due := next_repeat_date(current_date, p_repeat_day); end if;
  update debts set title = coalesce(p_title, ''), due_date = v_due, repeat_day = p_repeat_day, remind_days = p_remind_days,
    currency = coalesce(upper(p_currency), currency)
  where id = p_debt_id returning contact_id into v_contact;
  if v_contact is null then raise exception 'debt not found'; end if;
  update contacts set name = trim(p_contact_name), phone = nullif(trim(coalesce(p_contact_phone, '')), ''),
    email = nullif(lower(trim(coalesce(p_contact_email, ''))), '')
  where id = v_contact;
end $$;

grant execute on function add_debt, update_debt to authenticated;
