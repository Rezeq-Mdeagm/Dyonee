-- Live statement link: a shop sends a customer a private link that shows their balance and history, with no sign-up.
-- Nothing is public until someone who can edit the account creates the link. Turning it off makes the old link stop working.
create table if not exists statement_links (
  contact_id uuid primary key references contacts(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
-- No policies: the table is only reached through the functions below.
alter table statement_links enable row level security;
revoke all on statement_links from anon, authenticated;

-- The customer's link, or null when there is none. Any member can read it, view-only ones too, since they already see this customer.
-- With p_create, makes one (editors only).
create or replace function statement_link(p_contact_id uuid, p_create boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare v_account uuid; v_token text;
begin
  select account_id into v_account from contacts where id = p_contact_id;
  if v_account is null or not is_member(v_account) then raise exception 'not allowed'; end if;
  if p_create then
    if not can_edit(v_account) then raise exception 'not allowed'; end if;
    insert into statement_links (contact_id, created_by) values (p_contact_id, auth.uid()) on conflict (contact_id) do nothing;
  end if;
  select token into v_token from statement_links where contact_id = p_contact_id;
  return v_token;
end $$;

create or replace function stop_statement_link(p_contact_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  select account_id into v_account from contacts where id = p_contact_id;
  if v_account is null or not can_edit(v_account) then raise exception 'not allowed'; end if;
  delete from statement_links where contact_id = p_contact_id;
end $$;

-- What the customer sees. Whoever has the link can call this without signing in, so it returns only
-- the two names and what this customer owes: no phone, email, photo, reminders or other customers.
-- Undone entries are left out. Null when the link is wrong, was turned off, the customer is in the trash, or every owner of the
-- account is suspended.
create or replace function public_statement(p_token text) returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object(
    'account', a.name,
    'customer', c.name,
    'debts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', d.title, 'currency', d.currency, 'due_date', d.due_date, 'balance', b.balance,
        'entries', coalesce((
          select jsonb_agg(jsonb_build_object('kind', x.kind, 'amount', x.amount, 'note', x.note, 'at', x.occurred_at) order by x.occurred_at desc, x.id)
          from transactions x
          where x.debt_id = d.id and x.reverses is null
            and not exists (select 1 from transactions u where u.reverses = x.id)
        ), '[]'::jsonb)
      ) order by d.created_at)
      from debts d join debt_balances b on b.id = d.id
      where d.contact_id = c.id and d.status <> 'cancelled' and d.direction = 'owed_to_me'
    ), '[]'::jsonb)
  )
  from statement_links l
  join contacts c on c.id = l.contact_id
  join accounts a on a.id = c.account_id
  where l.token = p_token and c.deleted_at is null
    and exists (
      select 1 from account_members m join auth.users u on u.id = m.user_id
      where m.account_id = a.id and m.role::text = 'owner' and (u.banned_until is null or u.banned_until <= now())
    );
$$;

revoke all on function statement_link(uuid, boolean), stop_statement_link(uuid), public_statement(text) from public, anon;
grant execute on function statement_link(uuid, boolean), stop_statement_link(uuid) to authenticated;
grant execute on function public_statement(text) to anon, authenticated;
