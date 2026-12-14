-- Share an account with other people.
-- Roles: owner (everything), staff (shown as "Can edit": add, pay, edit customers and debts),
-- viewer (read only). Invites wait by email until that person signs in.
alter type member_role add value if not exists 'viewer';

-- Owner or staff, and not suspended. plpgsql so the new enum value is never parsed here.
create or replace function can_edit(acc uuid) returns boolean
language plpgsql stable security definer set search_path = public, auth as $$
begin
  return exists (select 1 from account_members m where m.account_id = acc and m.user_id = auth.uid() and m.role::text in ('owner', 'staff'))
     and not is_suspended();
end $$;

create or replace function is_owner(acc uuid) returns boolean
language plpgsql stable security definer set search_path = public, auth as $$
begin
  return exists (select 1 from account_members m where m.account_id = acc and m.user_id = auth.uid() and m.role::text = 'owner')
     and not is_suspended();
end $$;

-- Everyone in the account can read; only editors can write.
drop policy if exists "members manage contacts" on contacts;
create policy "members read contacts" on contacts for select using (is_member(account_id));
create policy "editors add contacts" on contacts for insert with check (can_edit(account_id));
create policy "editors change contacts" on contacts for update using (can_edit(account_id)) with check (can_edit(account_id));
create policy "editors delete contacts" on contacts for delete using (can_edit(account_id));

drop policy if exists "members manage debts" on debts;
create policy "members read debts" on debts for select using (is_member(account_id));
create policy "editors add debts" on debts for insert with check (can_edit(account_id));
create policy "editors change debts" on debts for update using (can_edit(account_id)) with check (can_edit(account_id));
create policy "editors delete debts" on debts for delete using (can_edit(account_id));

drop policy if exists "members manage transactions" on transactions;
create policy "members read transactions" on transactions for select
  using (is_member((select account_id from debts where debts.id = debt_id)));
create policy "editors add transactions" on transactions for insert
  with check (can_edit((select account_id from debts where debts.id = debt_id)));
create policy "editors change transactions" on transactions for update
  using (can_edit((select account_id from debts where debts.id = debt_id)))
  with check (can_edit((select account_id from debts where debts.id = debt_id)));
create policy "editors delete transactions" on transactions for delete
  using (can_edit((select account_id from debts where debts.id = debt_id)));

drop policy if exists "members manage reminders" on reminders;
create policy "members read reminders" on reminders for select
  using (is_member((select account_id from debts where debts.id = debt_id)));
create policy "editors manage reminders" on reminders for all
  using (can_edit((select account_id from debts where debts.id = debt_id)))
  with check (can_edit((select account_id from debts where debts.id = debt_id)));

-- Only the owner renames the account.
drop policy if exists "members update account" on accounts;
create policy "owner updates account" on accounts for update using (is_owner(id)) with check (is_owner(id));

-- Invites that wait for someone who has not signed in yet. Read and written only through the functions below.
create table if not exists account_invites (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  role text not null check (role in ('staff', 'viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (account_id, email)
);
alter table account_invites enable row level security;

-- Everyone in the account and the waiting invites. Any member can see the list.
create or replace function account_people(p_account_id uuid)
returns table (user_id uuid, email text, role text, is_me boolean, invite_id uuid)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_member(p_account_id) then raise exception 'not allowed'; end if;
  return query
    select m.user_id, u.email::text, m.role::text, m.user_id = auth.uid(), null::uuid
    from account_members m join auth.users u on u.id = m.user_id
    where m.account_id = p_account_id
    union all
    select null::uuid, i.email, i.role, false, i.id
    from account_invites i where i.account_id = p_account_id
    order by 5 nulls first, 3, 2;
end $$;

-- Owner adds someone by email. If they already use Dyonee they get access now; otherwise when they sign in.
create or replace function invite_member(p_account_id uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); v_user uuid;
begin
  if not is_owner(p_account_id) then raise exception 'not allowed'; end if;
  if p_role not in ('staff', 'viewer') then raise exception 'bad role'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'share.badEmail'; end if;
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user = auth.uid() then raise exception 'share.isYou'; end if;
  if v_user is not null then
    if exists (select 1 from account_members where account_id = p_account_id and user_id = v_user and role::text = 'owner') then
      raise exception 'share.isOwner';
    end if;
    execute 'insert into account_members (account_id, user_id, role) values ($1, $2, $3::member_role)
             on conflict (account_id, user_id) do update set role = excluded.role'
      using p_account_id, v_user, p_role;
    delete from account_invites where account_id = p_account_id and email = v_email;
    return 'added';
  end if;
  insert into account_invites (account_id, email, role, invited_by) values (p_account_id, v_email, p_role, auth.uid())
  on conflict (account_id, email) do update set role = excluded.role;
  return 'invited';
end $$;

-- Called after sign-in: turns waiting invites for my email into access.
create or replace function accept_invites() returns int
language plpgsql security definer set search_path = public, auth as $$
declare v_email text; v_count int := 0; r record;
begin
  if auth.uid() is null or is_suspended() then return 0; end if;
  -- Only a confirmed email can pick up an invite, so nobody can claim one by typing someone else's address.
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then return 0; end if;
  for r in select * from account_invites where email = v_email loop
    execute 'insert into account_members (account_id, user_id, role) values ($1, $2, $3::member_role) on conflict do nothing'
      using r.account_id, auth.uid(), r.role;
    v_count := v_count + 1;
  end loop;
  delete from account_invites where email = v_email;
  return v_count;
end $$;

create or replace function set_member_role(p_account_id uuid, p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_owner(p_account_id) then raise exception 'not allowed'; end if;
  if p_role not in ('staff', 'viewer') then raise exception 'bad role'; end if;
  if p_user_id = auth.uid() then raise exception 'share.isYou'; end if;
  execute 'update account_members set role = $3::member_role where account_id = $1 and user_id = $2 and role::text <> ''owner'''
    using p_account_id, p_user_id, p_role;
end $$;

-- Owner removes someone, or anyone leaves an account they were added to. The owner can't leave.
create or replace function remove_member(p_account_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if is_suspended() then raise exception 'not allowed'; end if;
  if not (is_owner(p_account_id) or p_user_id = auth.uid()) then raise exception 'not allowed'; end if;
  if exists (select 1 from account_members where account_id = p_account_id and user_id = p_user_id and role::text = 'owner') then
    raise exception 'share.ownerStays';
  end if;
  delete from account_members where account_id = p_account_id and user_id = p_user_id;
end $$;

create or replace function cancel_invite(p_invite_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_acc uuid;
begin
  select account_id into v_acc from account_invites where id = p_invite_id;
  if v_acc is null then return; end if;
  if not is_owner(v_acc) then raise exception 'not allowed'; end if;
  delete from account_invites where id = p_invite_id;
end $$;

revoke all on function can_edit(uuid), is_owner(uuid), account_people(uuid), invite_member(uuid, text, text), accept_invites(),
  set_member_role(uuid, uuid, text), remove_member(uuid, uuid), cancel_invite(uuid) from public, anon;
grant execute on function can_edit(uuid), is_owner(uuid), account_people(uuid), invite_member(uuid, text, text), accept_invites(),
  set_member_role(uuid, uuid, text), remove_member(uuid, uuid), cancel_invite(uuid) to authenticated;
