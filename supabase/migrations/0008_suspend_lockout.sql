-- Suspended users are locked out completely:
-- 1. A real date instead of 'infinity' (Supabase sign-in did not treat 'infinity' as banned).
-- 2. The database itself refuses every read and write from a suspended user, even with a token
--    that was issued before the suspension.

update auth.users set banned_until = '2999-01-01' where banned_until = 'infinity';

create or replace function is_suspended() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select u.banned_until > now() from auth.users u where u.id = auth.uid()), false);
$$;

create or replace function is_member(acc uuid) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from account_members m where m.account_id = acc and m.user_id = auth.uid())
     and not is_suspended();
$$;

-- Account list policy goes through is_member already; memberships are read directly, so guard them too.
drop policy if exists "own memberships" on account_members;
create policy "own memberships" on account_members for select using (user_id = auth.uid() and not is_suspended());
drop policy if exists "own devices" on devices;
create policy "own devices" on devices for all using (user_id = auth.uid() and not is_suspended()) with check (user_id = auth.uid() and not is_suspended());

create or replace function create_account(p_kind account_kind, p_name text, p_locale text default 'ar')
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if is_suspended() then raise exception 'suspended'; end if;
  insert into accounts (kind, name, locale) values (p_kind, p_name, p_locale) returning id into new_id;
  insert into account_members (account_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

create or replace function admin_set_suspended(p_user uuid, p_suspended boolean) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'not_yourself'; end if;
  update auth.users set banned_until = case when p_suspended then '2999-01-01'::timestamptz else null end where id = p_user;
  if p_suspended then delete from auth.sessions where user_id = p_user; end if;
end $$;

grant execute on function is_suspended to authenticated;
