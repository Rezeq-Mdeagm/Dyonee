-- Admin page: only users listed in "admins" can call these functions. Everything is checked
-- inside the database, so no secret key is needed in the website or the app.

-- Admins are listed by email. The account only counts as admin once that email is confirmed.
create table if not exists admins (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table admins enable row level security;
-- No policies: nobody can read or change this table through the API.

-- The owner of Dyonee.
insert into admins (email) values ('dyonee.app@gmail.com') on conflict do nothing;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from auth.users u join admins a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

-- Every user with how much they use the app.
create or replace function admin_users()
returns table (
  id uuid, email text, provider text, created_at timestamptz, last_sign_in_at timestamptz,
  confirmed boolean, suspended boolean, is_admin boolean,
  accounts int, customers int, debts int, open_debts int
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
  select u.id, u.email::text, coalesce(u.raw_app_meta_data->>'provider', 'email'), u.created_at, u.last_sign_in_at,
    u.email_confirmed_at is not null, coalesce(u.banned_until > now(), false), exists (select 1 from admins a where a.email = lower(u.email)),
    (select count(*)::int from account_members m where m.user_id = u.id),
    (select count(*)::int from contacts c join account_members m on m.account_id = c.account_id where m.user_id = u.id),
    (select count(*)::int from debts d join account_members m on m.account_id = d.account_id where m.user_id = u.id),
    (select count(*)::int from debts d join account_members m on m.account_id = d.account_id where m.user_id = u.id and d.status = 'open')
  from auth.users u
  order by u.created_at desc;
end $$;

-- Suspend (block sign-in) or let back in. Supabase refuses sign-in and token refresh while banned_until is in the future.
create or replace function admin_set_suspended(p_user uuid, p_suspended boolean) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'not_yourself'; end if;
  update auth.users set banned_until = case when p_suspended then 'infinity'::timestamptz else null end where id = p_user;
  if p_suspended then delete from auth.sessions where user_id = p_user; end if;
end $$;

-- Delete a user and the accounts only they belong to (with those accounts' customers, debts and history).
create or replace function admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'not_yourself'; end if;
  delete from accounts a
  where exists (select 1 from account_members m where m.account_id = a.id and m.user_id = p_user)
    and not exists (select 1 from account_members m where m.account_id = a.id and m.user_id <> p_user);
  update transactions set created_by = null where created_by = p_user;
  delete from auth.users where id = p_user;
end $$;

revoke execute on function is_admin, admin_users, admin_set_suspended, admin_delete_user from public, anon;
grant execute on function is_admin, admin_users, admin_set_suspended, admin_delete_user to authenticated;
