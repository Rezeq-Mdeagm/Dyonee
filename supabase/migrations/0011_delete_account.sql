-- Remove a whole account (its customers, debts and history go with it). Only the account's owner can do it.
create or replace function delete_account(p_account_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if is_suspended() or not exists (
    select 1 from account_members m where m.account_id = p_account_id and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'not allowed';
  end if;
  delete from accounts where id = p_account_id;
end $$;
revoke all on function delete_account(uuid) from public, anon;
grant execute on function delete_account(uuid) to authenticated;
