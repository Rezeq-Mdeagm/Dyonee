-- Atomic helpers used by the web and mobile apps.
-- They run as the caller (security invoker), so row-level security still applies.

create or replace function add_debt(
  p_account_id uuid,
  p_contact_name text,
  p_contact_phone text,
  p_direction debt_direction,
  p_title text,
  p_amount bigint,
  p_due_date date default null,
  p_contact_id uuid default null
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_contact uuid := p_contact_id;
  v_debt uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if v_contact is null then
    insert into contacts (account_id, name, phone)
    values (p_account_id, trim(p_contact_name), nullif(trim(coalesce(p_contact_phone, '')), ''))
    returning id into v_contact;
  end if;
  insert into debts (account_id, contact_id, direction, title, currency, due_date)
  select p_account_id, v_contact, p_direction, coalesce(p_title, ''), a.currency, p_due_date
  from accounts a where a.id = p_account_id
  returning id into v_debt;
  if v_debt is null then raise exception 'account not found'; end if;
  insert into transactions (debt_id, kind, amount, created_by) values (v_debt, 'charge', p_amount, auth.uid());
  return v_debt;
end $$;

create or replace function record_payment(
  p_debt_id uuid,
  p_amount bigint,
  p_method text default 'cash',
  p_note text default null
) returns bigint language plpgsql security invoker set search_path = public as $$
declare v_balance bigint;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select balance into v_balance from debt_balances where id = p_debt_id;
  if v_balance is null then raise exception 'debt not found'; end if;
  if p_amount > v_balance then raise exception 'payment is larger than the balance'; end if;
  insert into transactions (debt_id, kind, amount, method, note, created_by)
  values (p_debt_id, 'payment', p_amount, p_method, p_note, auth.uid());
  v_balance := v_balance - p_amount;
  update debts set status = case when v_balance <= 0 then 'paid'::debt_status else 'open'::debt_status end
  where id = p_debt_id;
  return v_balance;
end $$;

-- Contacts with their total open balance, for the customers list.
create or replace view contact_balances with (security_invoker = true) as
select c.id, c.account_id, c.name, c.phone,
  coalesce(sum(b.balance) filter (where b.status = 'open'), 0) as balance,
  count(b.id) filter (where b.status = 'open') as open_debts,
  min(b.due_date) filter (where b.status = 'open') as next_due
from contacts c
left join debt_balances b on b.contact_id = c.id
group by c.id;

grant execute on function add_debt, record_payment, create_account to authenticated;
