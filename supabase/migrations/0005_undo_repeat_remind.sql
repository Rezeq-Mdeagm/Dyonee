-- Undo a history entry, monthly repeating due dates, and per-debt reminders.

-- 1. Undo: an undo is a new 'adjustment' entry that cancels the original. Nothing is deleted,
--    so the history shows both the original (marked as undone) and the undo itself.
alter table transactions add column if not exists reverses uuid references transactions(id) on delete cascade;
create unique index if not exists transactions_reverses_once on transactions (reverses) where reverses is not null;

-- 2. Repeating due date: due every month on this day (1-31; short months use their last day).
alter table debts add column if not exists repeat_day smallint check (repeat_day between 1 and 31);
-- 3. Reminder: notify this many days before the due date (null = no reminder).
alter table debts add column if not exists remind_days smallint check (remind_days between 0 and 60);

-- debt_balances is "select d.*", so it (and contact_balances, built on it) is rebuilt to show the new columns.
drop view if exists contact_balances;
drop view if exists debt_balances;
create view debt_balances with (security_invoker = true) as
select d.*,
  coalesce(sum(case t.kind when 'charge' then t.amount when 'payment' then -t.amount else t.amount end), 0) as balance
from debts d
left join transactions t on t.debt_id = d.id
group by d.id;
create view contact_balances with (security_invoker = true) as
select c.id, c.account_id, c.name, c.phone,
  coalesce(sum(b.balance) filter (where b.status = 'open'), 0) as balance,
  count(b.id) filter (where b.status = 'open') as open_debts,
  min(b.due_date) filter (where b.status = 'open') as next_due
from contacts c
left join debt_balances b on b.contact_id = c.id
group by c.id;
grant select on debt_balances, contact_balances to authenticated;

-- The given day in the month of p_month, clamped to that month's last day.
create or replace function day_in_month(p_month date, p_day int) returns date language sql immutable as $$
  select (date_trunc('month', p_month)::date
    + (least(p_day, extract(day from (date_trunc('month', p_month) + interval '1 month - 1 day'))::int) - 1));
$$;

-- First date on or after p_from that falls on p_day.
create or replace function next_repeat_date(p_from date, p_day int) returns date language sql immutable as $$
  select case when day_in_month(p_from, p_day) >= p_from then day_in_month(p_from, p_day)
              else day_in_month((p_from + interval '1 month')::date, p_day) end;
$$;

create or replace function undo_transaction(p_tx_id uuid) returns bigint
language plpgsql security invoker set search_path = public as $$
declare
  v_tx transactions%rowtype;
  v_balance bigint;
  v_delta bigint;
begin
  select * into v_tx from transactions where id = p_tx_id;
  if v_tx.id is null then raise exception 'not found'; end if;
  if v_tx.reverses is not null then raise exception 'undo_of_undo'; end if;
  if exists (select 1 from transactions where reverses = p_tx_id) then raise exception 'already_undone'; end if;
  v_delta := case v_tx.kind when 'charge' then -v_tx.amount when 'payment' then v_tx.amount else -v_tx.amount end;
  select balance into v_balance from debt_balances where id = v_tx.debt_id;
  if v_balance + v_delta < 0 then raise exception 'undo_negative'; end if;
  insert into transactions (debt_id, kind, amount, method, reverses, created_by)
  values (v_tx.debt_id, 'adjustment', v_delta, null, v_tx.id, auth.uid());
  v_balance := v_balance + v_delta;
  update debts set status = case when v_balance <= 0 then 'paid'::debt_status else 'open'::debt_status end
  where id = v_tx.debt_id and status <> 'cancelled';
  return v_balance;
end $$;

-- add_debt with repeat day and reminder. With a repeat day and no date, the first due date is the next such day.
drop function if exists add_debt(uuid, text, text, debt_direction, text, bigint, date, uuid);
create or replace function add_debt(
  p_account_id uuid, p_contact_name text, p_contact_phone text, p_direction debt_direction, p_title text, p_amount bigint,
  p_due_date date default null, p_contact_id uuid default null, p_repeat_day smallint default null, p_remind_days smallint default null
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_contact uuid := p_contact_id;
  v_debt uuid;
  v_due date := p_due_date;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if v_due is null and p_repeat_day is not null then v_due := next_repeat_date(current_date, p_repeat_day); end if;
  if v_contact is null then
    insert into contacts (account_id, name, phone)
    values (p_account_id, trim(p_contact_name), nullif(trim(coalesce(p_contact_phone, '')), ''))
    returning id into v_contact;
  end if;
  insert into debts (account_id, contact_id, direction, title, currency, due_date, repeat_day, remind_days)
  select p_account_id, v_contact, p_direction, coalesce(p_title, ''), a.currency, v_due, p_repeat_day, p_remind_days
  from accounts a where a.id = p_account_id
  returning id into v_debt;
  if v_debt is null then raise exception 'account not found'; end if;
  insert into transactions (debt_id, kind, amount, created_by) values (v_debt, 'charge', p_amount, auth.uid());
  return v_debt;
end $$;

-- A payment on a repeating debt moves the due date to the next month.
create or replace function record_payment(p_debt_id uuid, p_amount bigint, p_method text default 'cash', p_note text default null)
returns bigint language plpgsql security invoker set search_path = public as $$
declare v_balance bigint; v_debt debts%rowtype;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select balance into v_balance from debt_balances where id = p_debt_id;
  if v_balance is null then raise exception 'debt not found'; end if;
  if p_amount > v_balance then raise exception 'payment is larger than the balance'; end if;
  insert into transactions (debt_id, kind, amount, method, note, created_by)
  values (p_debt_id, 'payment', p_amount, p_method, p_note, auth.uid());
  v_balance := v_balance - p_amount;
  select * into v_debt from debts where id = p_debt_id;
  update debts set
    status = case when v_balance <= 0 then 'paid'::debt_status else 'open'::debt_status end,
    due_date = case when v_debt.repeat_day is not null and v_balance > 0
      then day_in_month((coalesce(v_debt.due_date, current_date) + interval '1 month')::date, v_debt.repeat_day)
      else due_date end
  where id = p_debt_id;
  return v_balance;
end $$;

drop function if exists update_debt(uuid, text, date, text, text);
create or replace function update_debt(
  p_debt_id uuid, p_title text, p_due_date date, p_contact_name text, p_contact_phone text,
  p_repeat_day smallint default null, p_remind_days smallint default null
) returns void language plpgsql security invoker set search_path = public as $$
declare v_contact uuid; v_due date := p_due_date;
begin
  if v_due is null and p_repeat_day is not null then v_due := next_repeat_date(current_date, p_repeat_day); end if;
  update debts set title = coalesce(p_title, ''), due_date = v_due, repeat_day = p_repeat_day, remind_days = p_remind_days
  where id = p_debt_id returning contact_id into v_contact;
  if v_contact is null then raise exception 'debt not found'; end if;
  update contacts set name = trim(p_contact_name), phone = nullif(trim(coalesce(p_contact_phone, '')), '') where id = v_contact;
end $$;

grant execute on function add_debt, record_payment, update_debt, undo_transaction, day_in_month, next_repeat_date to authenticated;
