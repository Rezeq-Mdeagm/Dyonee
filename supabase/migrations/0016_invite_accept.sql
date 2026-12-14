-- Invites now wait for the invited person to accept, even when they already use Dyonee.
-- The owner's email box tells them while typing whether that email has a Dyonee account.

-- Owner only: does this exact email have a Dyonee account? (Exact match only, so nobody can browse other people's emails.)
create or replace function email_has_account(p_account_id uuid, p_email text) returns boolean
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_owner(p_account_id) then raise exception 'not allowed'; end if;
  return exists (select 1 from auth.users where lower(email) = lower(trim(p_email)));
end $$;

-- Emails of people already in any account I own, to suggest when adding someone to another one.
create or replace function my_known_people() returns table (email text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if auth.uid() is null or is_suspended() then return; end if;
  return query
    select distinct lower(u.email)::text
    from account_members mine
    join account_members m on m.account_id = mine.account_id and m.user_id <> auth.uid()
    join auth.users u on u.id = m.user_id
    where mine.user_id = auth.uid() and mine.role::text = 'owner'
    union
    select distinct i.email from account_invites i
    join account_members mine on mine.account_id = i.account_id and mine.user_id = auth.uid() and mine.role::text = 'owner'
    order by 1;
end $$;

create or replace function invite_member(p_account_id uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); v_user uuid;
begin
  if not is_owner(p_account_id) then raise exception 'not allowed'; end if;
  if p_role not in ('staff', 'viewer') then raise exception 'bad role'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'share.badEmail'; end if;
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user = auth.uid() then raise exception 'share.isYou'; end if;
  if v_user is not null and exists (select 1 from account_members where account_id = p_account_id and user_id = v_user) then
    -- Already inside: just change what they can do.
    execute 'update account_members set role = $3::member_role where account_id = $1 and user_id = $2 and role::text <> ''owner'''
      using p_account_id, v_user, p_role;
    return 'updated';
  end if;
  insert into account_invites (account_id, email, role, invited_by) values (p_account_id, v_email, p_role, auth.uid())
  on conflict (account_id, email) do update set role = excluded.role, created_at = now();
  return case when v_user is null then 'invited_new' else 'invited' end;
end $$;

-- Invites waiting for me (confirmed email only).
create or replace function my_invites() returns table (id uuid, account_name text, account_kind text, role text, invited_by text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
declare v_email text;
begin
  if auth.uid() is null or is_suspended() then return; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is null then return; end if;
  return query
    select i.id, a.name, a.kind::text, i.role, coalesce(u.email::text, ''), i.created_at
    from account_invites i join accounts a on a.id = i.account_id left join auth.users u on u.id = i.invited_by
    where i.email = v_email order by i.created_at;
end $$;

-- Accept or decline one invite. Returns the account id when accepted.
create or replace function respond_invite(p_invite_id uuid, p_accept boolean) returns uuid
language plpgsql security definer set search_path = public, auth as $$
declare v_email text; r account_invites%rowtype;
begin
  if auth.uid() is null or is_suspended() then raise exception 'not allowed'; end if;
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  select * into r from account_invites where id = p_invite_id and email = v_email;
  if r.id is null then raise exception 'share.inviteGone'; end if;
  delete from account_invites where id = r.id;
  if not p_accept then return null; end if;
  execute 'insert into account_members (account_id, user_id, role) values ($1, $2, $3::member_role) on conflict do nothing'
    using r.account_id, auth.uid(), r.role;
  return r.account_id;
end $$;

-- Invites no longer turn into access on their own.
create or replace function accept_invites() returns int
language sql stable as $$ select 0 $$;

revoke all on function email_has_account(uuid, text), my_known_people(), my_invites(), respond_invite(uuid, boolean) from public, anon;
grant execute on function email_has_account(uuid, text), my_known_people(), my_invites(), respond_invite(uuid, boolean) to authenticated;
