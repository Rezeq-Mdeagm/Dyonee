-- More features: add to an existing debt, edit a debt. (Deleting uses the existing row-level policies.)

-- Add more to an existing debt (reopens it if it was paid).
create or replace function add_charge(p_debt_id uuid, p_amount bigint, p_note text default null)
returns bigint language plpgsql security invoker set search_path = public as $$
declare v_balance bigint;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  insert into transactions (debt_id, kind, amount, note, created_by) values (p_debt_id, 'charge', p_amount, p_note, auth.uid());
  select balance into v_balance from debt_balances where id = p_debt_id;
  if v_balance is null then raise exception 'debt not found'; end if;
  update debts set status = 'open' where id = p_debt_id and v_balance > 0;
  return v_balance;
end $$;

-- Edit a debt and its contact details in one call.
create or replace function update_debt(p_debt_id uuid, p_title text, p_due_date date, p_contact_name text, p_contact_phone text)
returns void language plpgsql security invoker set search_path = public as $$
declare v_contact uuid;
begin
  update debts set title = coalesce(p_title, ''), due_date = p_due_date where id = p_debt_id returning contact_id into v_contact;
  if v_contact is null then raise exception 'debt not found'; end if;
  update contacts set name = trim(p_contact_name), phone = nullif(trim(coalesce(p_contact_phone, '')), '') where id = v_contact;
end $$;

grant execute on function add_charge, update_debt to authenticated;
