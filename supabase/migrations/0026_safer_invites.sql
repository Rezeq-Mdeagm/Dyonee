-- An invite can only be taken by the person it was meant for.
-- While "Confirm email" is off in Supabase, anyone can sign up with anyone's address, so an address alone proves nothing.
-- Each invite now has a short code, which travels in the link the owner sends. It is asked for only when the address isn't proven
-- (proven = signed in with Google, or confirmed through an email).

create or replace function private.invite_code() returns text
language sql volatile set search_path = '' as $$
  -- 8 characters without look-alikes (no 0/O, 1/I/L): easy to read out over the phone, about 850 billion combinations.
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '')
  from (select extensions.gen_random_bytes(8) as b) r, generate_series(0, 7) i;
$$;

alter table account_invites add column if not exists code text;
alter table account_invites add column if not exists wrong_codes int not null default 0;
update account_invites set code = private.invite_code() where code is null;
alter table account_invites alter column code set default private.invite_code(), alter column code set not null;

-- Has this person shown that the address is theirs?
create or replace function private.email_proven(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_user and u.email_confirmed_at is not null
      and (u.confirmation_sent_at is not null
        or exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google' and lower(i.identity_data ->> 'email') = lower(u.email)))
  );
$$;

-- Invites waiting for me. Without proof of the address the sender's email is left out, and accepting needs the code.
drop function if exists my_invites();
create function my_invites() returns table (id uuid, account_name text, account_kind text, role text, invited_by text, created_at timestamptz, needs_code boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_email text; v_proven boolean := private.email_proven(auth.uid());
begin
  if auth.uid() is null or public.is_suspended() then return; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is null then return; end if;
  return query
    select i.id, a.name, a.kind::text, i.role, case when v_proven then coalesce(u.email::text, '') else '' end, i.created_at, not v_proven
    from public.account_invites i join public.accounts a on a.id = i.account_id left join auth.users u on u.id = i.invited_by
    where i.email = v_email order by i.created_at;
end $$;

-- Accept or decline one invite. Returns the account id, and null when the code was wrong.
drop function if exists respond_invite(uuid, boolean);
create function respond_invite(p_invite_id uuid, p_accept boolean, p_code text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_email text; r public.account_invites%rowtype;
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  select * into r from public.account_invites i where i.id = p_invite_id and i.email = v_email for update;
  if r.id is null then raise exception 'share.inviteGone'; end if;
  if not private.email_proven(auth.uid()) then
    if r.wrong_codes >= 10 then raise exception 'share.codeBlocked'; end if;
    if p_code is null then
      -- An Android app from before this update can't ask for the code. It shows this text as it is, so it says where to go.
      raise exception '%', case (select a.locale from public.accounts a where a.id = r.account_id)
        when 'ar' then 'هذه الدعوة تحتاج إلى رمز الدعوة من المالك. سجّل الدخول في dyonee.vercel.app وأدخله هناك.'
        when 'he' then 'להזמנה הזו צריך קוד הזמנה מהבעלים. היכנסו ל-dyonee.vercel.app והזינו אותו שם.'
        when 'ru' then 'Для этого приглашения нужен код от владельца. Войдите на dyonee.vercel.app и введите его там.'
        else 'This invite needs the invite code from the owner. Sign in at dyonee.vercel.app and enter it there.' end;
    end if;
    if btrim(p_code) = '' then raise exception 'share.needsCode'; end if;
    if upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) <> r.code then
      -- An error would also take back this count, so a wrong code answers with nothing instead.
      update public.account_invites set wrong_codes = wrong_codes + 1 where id = r.id;
      return null;
    end if;
  end if;
  delete from public.account_invites where id = r.id;
  if not p_accept then return r.account_id; end if;
  insert into public.account_members (account_id, user_id, role) values (r.account_id, auth.uid(), r.role::public.member_role) on conflict do nothing;
  return r.account_id;
end $$;

-- The owner also sees each waiting invite's code, to send it. Nobody else does.
drop function if exists account_people(uuid);
create function account_people(p_account_id uuid)
returns table (user_id uuid, email text, role text, is_me boolean, invite_id uuid, code text)
language plpgsql stable security definer set search_path = '' as $$
declare v_owner boolean := public.is_owner(p_account_id);
begin
  if not public.is_member(p_account_id) then raise exception 'not allowed'; end if;
  return query
    select m.user_id, u.email::text, m.role::text, m.user_id = auth.uid(), null::uuid, null::text
    from public.account_members m join auth.users u on u.id = m.user_id
    where m.account_id = p_account_id
    union all
    select null::uuid, i.email, i.role, false, i.id, case when v_owner then i.code end
    from public.account_invites i where i.account_id = p_account_id
    order by 5 nulls first, 3, 2;
end $$;

-- "Does this address use Dyonee?" answers a stranger's question about someone, so it can't be asked without end: 40 times an hour.
create table if not exists private.lookups (user_id uuid not null references auth.users(id) on delete cascade, at timestamptz not null default now());
create index if not exists lookups_idx on private.lookups (user_id, at);
create or replace function private.count_lookup() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.lookups where user_id = auth.uid() and at < now() - interval '1 hour';
  if (select count(*) from private.lookups where user_id = auth.uid()) >= 40 then raise exception 'share.tooManyLookups'; end if;
  insert into private.lookups (user_id) values (auth.uid());
end $$;

create or replace function email_has_account(p_account_id uuid, p_email text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_owner(p_account_id) then raise exception 'not allowed'; end if;
  perform private.count_lookup();
  return exists (select 1 from auth.users u where lower(u.email) = lower(btrim(p_email)));
end $$;

-- Inviting the same address again makes a new code, so an old link stops working.
create or replace function invite_member(p_account_id uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_user uuid;
begin
  if not public.is_owner(p_account_id) then raise exception 'not allowed'; end if;
  if p_role not in ('staff', 'viewer') then raise exception 'bad role'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'share.badEmail'; end if;
  perform private.count_lookup();
  select u.id into v_user from auth.users u where lower(u.email) = v_email limit 1;
  if v_user = auth.uid() then raise exception 'share.isYou'; end if;
  if v_user is not null and exists (select 1 from public.account_members m where m.account_id = p_account_id and m.user_id = v_user) then
    -- Already inside: just change what they can do.
    update public.account_members m set role = p_role::public.member_role where m.account_id = p_account_id and m.user_id = v_user and m.role::text <> 'owner';
    return 'updated';
  end if;
  insert into public.account_invites (account_id, email, role, invited_by) values (p_account_id, v_email, p_role, auth.uid())
  on conflict (account_id, email) do update set role = excluded.role, created_at = now(), code = private.invite_code(), wrong_codes = 0;
  return case when v_user is null then 'invited_new' else 'invited' end;
end $$;

-- An existing user can't become the admin address by changing their email to it, unless Google says it is theirs.
create or replace function public.block_admin_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if lower(new.email) is distinct from lower(old.email) and exists (select 1 from public.admins a where a.email = lower(new.email))
     and not exists (select 1 from auth.identities i where i.user_id = new.id and i.provider = 'google' and lower(i.identity_data ->> 'email') = lower(new.email)) then
    raise exception 'This email can only sign in with Google';
  end if;
  return new;
end $$;
drop trigger if exists block_admin_email_change on auth.users;
create trigger block_admin_email_change before update of email on auth.users for each row execute function public.block_admin_email_change();

-- The daily reminder job gave up waiting after 5 seconds, so its answer was never seen. Same job, more patience, and a second
-- run two hours later: a reminder is written down only once it was really sent, so that run sends just what failed before.
select cron.unschedule('dyonee-daily-notify') where exists (select 1 from cron.job where jobname = 'dyonee-daily-notify');
select cron.schedule('dyonee-daily-notify', '0 7,9 * * *', $$
  select net.http_post(
    url := 'https://imlfrgsbihsfkavurcaq.supabase.co/functions/v1/daily-notify',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select secret from private.cron_secret where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);

-- When a reminder was opened in WhatsApp or SMS, so nobody reminds the same customer twice in a row by accident.
create or replace function log_reminder(p_debt_id uuid, p_channel text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_debt public.debts%rowtype;
begin
  if p_channel not in ('sms', 'whatsapp') then raise exception 'bad channel'; end if;
  v_debt := private.lock_debt(p_debt_id);
  insert into public.reminders (debt_id, channel, send_at, sent_at) values (v_debt.id, p_channel, now(), now());
end $$;

revoke all on function
  private.invite_code(), private.email_proven(uuid), private.count_lookup(), public.block_admin_email_change()
from public, anon, authenticated;
revoke all on function
  my_invites(), respond_invite(uuid, boolean, text), account_people(uuid), email_has_account(uuid, text), invite_member(uuid, text, text), log_reminder(uuid, text)
from public, anon;
grant execute on function
  my_invites(), respond_invite(uuid, boolean, text), account_people(uuid), email_has_account(uuid, text), invite_member(uuid, text, text), log_reminder(uuid, text)
to authenticated;
