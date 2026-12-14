-- Allow paying more than the balance. The extra stays on the debt as credit (a negative balance),
-- and the debt counts as paid. Undo no longer refuses to go below zero for the same reason.
create or replace function record_payment(
  p_debt_id uuid, p_amount bigint, p_method text default 'cash', p_note text default null, p_method_detail text default null
) returns bigint language plpgsql security invoker set search_path = public as $$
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
      then day_in_month((coalesce(v_debt.due_date, current_date) + interval '1 month')::date, v_debt.repeat_day)
      else due_date end
  where id = p_debt_id and status <> 'cancelled';
  return v_balance;
end $$;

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
  insert into transactions (debt_id, kind, amount, method, reverses, created_by)
  values (v_tx.debt_id, 'adjustment', v_delta, null, v_tx.id, auth.uid());
  v_balance := v_balance + v_delta;
  update debts set status = case when v_balance <= 0 then 'paid'::debt_status else 'open'::debt_status end
  where id = v_tx.debt_id and status <> 'cancelled';
  return v_balance;
end $$;
