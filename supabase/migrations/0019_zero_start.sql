-- A new customer can be added with nothing owed yet (amount 0): the customer and an empty debt are created, with no charge.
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
  if p_amount > 0 then
    insert into transactions (debt_id, kind, amount, created_by) values (v_debt, 'charge', p_amount, auth.uid());
  end if;
  return v_debt;
end $$;
