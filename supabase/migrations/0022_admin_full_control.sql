-- Admin page, full control: see every account (shop or personal) with its members, waiting
-- invites, customers and debts, and change them. Every function checks is_admin() inside the
-- database, so nobody else can call them even with the website's public key.

-- Every account, with who owns it and how big it is.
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
    (select count(*)::int from contacts c where c.account_id = a.id),
    (select count(*)::int from debts d where d.account_id = a.id),
    (select count(*)::int from debts d where d.account_id = a.id and d.status = 'open')
  from accounts a
  order by a.created_at desc;
end $$;

-- Members and waiting invites of one account.
create or replace function admin_account_people(p_account uuid)
returns table (user_id uuid, email text, role text, invite_id uuid, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
    select m.user_id, u.email::text, m.role::text, null::uuid, null::timestamptz
    from account_members m join auth.users u on u.id = m.user_id
    where m.account_id = p_account
    union all
    select null::uuid, i.email, i.role, i.id, i.created_at
    from account_invites i where i.account_id = p_account
    order by 4 nulls first, 3, 2;
end $$;

-- Debts of one account with the customer and the balance.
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
    where d.account_id = p_account
    group by d.id, c.name, c.phone
    order by (d.status = 'open') desc, d.created_at desc;
end $$;

-- Customers of one account.
create or replace function admin_account_contacts(p_account uuid)
returns table (id uuid, name text, phone text, email text, debts int, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
    select c.id, c.name, c.phone, c.email, (select count(*)::int from debts d where d.contact_id = c.id), c.created_at
    from contacts c where c.account_id = p_account
    order by c.name;
end $$;

-- Every account one user belongs to, with their role there.
create or replace function admin_user_accounts(p_user uuid)
returns table (id uuid, kind text, name text, role text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
    select a.id, a.kind::text, a.name, m.role::text
    from account_members m join accounts a on a.id = m.account_id
    where m.user_id = p_user
    order by a.created_at;
end $$;

-- Waiting invites sent to one user's email.
create or replace function admin_user_invites(p_user uuid)
returns table (id uuid, account_id uuid, account_name text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
    select i.id, a.id, a.name, i.role, i.created_at
    from account_invites i join accounts a on a.id = i.account_id
    join auth.users u on lower(u.email) = i.email
    where u.id = p_user
    order by i.created_at;
end $$;

-- Add someone to an account right away (no invite to accept). If nobody uses that email yet,
-- an invite waits for them instead. Returns 'added', 'updated' or 'invited_new'.
create or replace function admin_add_member(p_account uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); v_user uuid;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_role not in ('owner', 'staff', 'viewer') then raise exception 'bad role'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'share.badEmail'; end if;
  if not exists (select 1 from accounts where id = p_account) then raise exception 'admin.accountGone'; end if;
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user is null then
    if p_role = 'owner' then raise exception 'admin.ownerNeedsUser'; end if;
    insert into account_invites (account_id, email, role, invited_by) values (p_account, v_email, p_role, auth.uid())
    on conflict (account_id, email) do update set role = excluded.role, created_at = now();
    return 'invited_new';
  end if;
  if exists (select 1 from account_members where account_id = p_account and user_id = v_user) then
    perform admin_set_member_role(p_account, v_user, p_role);
    delete from account_invites where account_id = p_account and email = v_email;
    return 'updated';
  end if;
  execute 'insert into account_members (account_id, user_id, role) values ($1, $2, $3::member_role)'
    using p_account, v_user, p_role;
  delete from account_invites where account_id = p_account and email = v_email;
  return 'added';
end $$;

-- Change what a member can do. An account always keeps at least one owner.
create or replace function admin_set_member_role(p_account uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_role not in ('owner', 'staff', 'viewer') then raise exception 'bad role'; end if;
  if p_role <> 'owner'
     and exists (select 1 from account_members where account_id = p_account and user_id = p_user and role::text = 'owner')
     and not exists (select 1 from account_members where account_id = p_account and user_id <> p_user and role::text = 'owner') then
    raise exception 'admin.lastOwner';
  end if;
  execute 'update account_members set role = $3::member_role where account_id = $1 and user_id = $2'
    using p_account, p_user, p_role;
end $$;

-- Take someone out of an account. The last owner can't be removed (delete the account instead).
create or replace function admin_remove_member(p_account uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if exists (select 1 from account_members where account_id = p_account and user_id = p_user and role::text = 'owner')
     and not exists (select 1 from account_members where account_id = p_account and user_id <> p_user and role::text = 'owner') then
    raise exception 'admin.lastOwner';
  end if;
  delete from account_members where account_id = p_account and user_id = p_user;
end $$;

create or replace function admin_cancel_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  delete from account_invites where id = p_invite;
end $$;

create or replace function admin_rename_account(p_account uuid, p_name text) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if trim(coalesce(p_name, '')) = '' then raise exception 'admin.nameEmpty'; end if;
  update accounts set name = trim(p_name) where id = p_account;
end $$;

-- Deletes the account with its customers, debts, history and invites.
create or replace function admin_delete_account(p_account uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  delete from accounts where id = p_account;
end $$;

-- Deletes one debt with its history.
create or replace function admin_delete_debt(p_debt uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  delete from debts where id = p_debt;
end $$;

-- Change a user's sign-in email. Only for email sign-in users (Google decides a Google user's
-- email). Refused for admin addresses, so this can never hand out admin rights.
create or replace function admin_update_user_email(p_user uuid, p_email text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); v_provider text;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'not_yourself'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'share.badEmail'; end if;
  if exists (select 1 from admins where email = v_email)
     or exists (select 1 from auth.users u join admins a on a.email = lower(u.email) where u.id = p_user) then
    raise exception 'admin.adminEmail';
  end if;
  select coalesce(raw_app_meta_data->>'provider', 'email') into v_provider from auth.users where id = p_user;
  if v_provider is null then raise exception 'admin.userGone'; end if;
  if v_provider <> 'email' then raise exception 'admin.googleEmail'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email and id <> p_user) then raise exception 'admin.emailTaken'; end if;
  update auth.users set email = v_email, email_change = '', email_change_token_new = '', updated_at = now() where id = p_user;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
  where user_id = p_user and provider = 'email';
end $$;

-- Mark a user's email as confirmed (when they can't find the confirmation email).
create or replace function admin_confirm_email(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = p_user;
end $$;

-- Sign a user out on every device (they can sign in again).
create or replace function admin_sign_out_user(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'not_yourself'; end if;
  delete from auth.sessions where user_id = p_user;
end $$;

revoke all on function
  admin_accounts(), admin_account_people(uuid), admin_account_debts(uuid), admin_account_contacts(uuid),
  admin_user_accounts(uuid), admin_user_invites(uuid), admin_add_member(uuid, text, text),
  admin_set_member_role(uuid, uuid, text), admin_remove_member(uuid, uuid), admin_cancel_invite(uuid),
  admin_rename_account(uuid, text), admin_delete_account(uuid), admin_delete_debt(uuid),
  admin_update_user_email(uuid, text), admin_confirm_email(uuid), admin_sign_out_user(uuid)
from public, anon;
grant execute on function
  admin_accounts(), admin_account_people(uuid), admin_account_debts(uuid), admin_account_contacts(uuid),
  admin_user_accounts(uuid), admin_user_invites(uuid), admin_add_member(uuid, text, text),
  admin_set_member_role(uuid, uuid, text), admin_remove_member(uuid, uuid), admin_cancel_invite(uuid),
  admin_rename_account(uuid, text), admin_delete_account(uuid), admin_delete_debt(uuid),
  admin_update_user_email(uuid, text), admin_confirm_email(uuid), admin_sign_out_user(uuid)
to authenticated;
