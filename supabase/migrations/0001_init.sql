-- Dyonee schema: accounts, contacts, debts, transactions, reminders, devices.
-- Money is stored as bigint minor units (agorot for ILS).
-- Every table is protected by row-level security: a user sees only accounts they belong to.

create type account_kind as enum ('shop', 'personal');
create type member_role as enum ('owner', 'staff');
create type debt_direction as enum ('owed_to_me', 'i_owe');
create type debt_status as enum ('open', 'paid', 'cancelled');
create type tx_kind as enum ('charge', 'payment', 'adjustment');

create table accounts (
  id uuid primary key default gen_random_uuid(),
  kind account_kind not null,
  name text not null,
  currency char(3) not null default 'ILS',
  locale text not null default 'ar' check (locale in ('ar', 'he', 'en', 'ru')),
  created_at timestamptz not null default now()
);

create table account_members (
  account_id uuid not null references accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role member_role not null default 'owner',
  primary key (account_id, user_id)
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  phone text,
  note text,
  created_at timestamptz not null default now()
);
create index on contacts (account_id);

create table debts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  direction debt_direction not null,
  title text not null default '',
  currency char(3) not null default 'ILS',
  due_date date,
  status debt_status not null default 'open',
  auto_remind boolean not null default false,
  created_at timestamptz not null default now()
);
create index on debts (account_id, status, due_date);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references debts(id) on delete cascade,
  kind tx_kind not null,
  amount bigint not null check (kind = 'adjustment' or amount > 0),
  method text check (method in ('cash', 'card', 'bank', 'bit', 'paybox', 'other')),
  note text,
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create index on transactions (debt_id, occurred_at);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references debts(id) on delete cascade,
  channel text not null check (channel in ('push', 'sms', 'whatsapp')),
  send_at timestamptz not null,
  sent_at timestamptz
);
create index on reminders (send_at) where sent_at is null;

create table devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  push_token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  locale text not null default 'ar',
  updated_at timestamptz not null default now()
);

-- Balance per debt, used by lists and dashboards.
create view debt_balances with (security_invoker = true) as
select d.*,
  coalesce(sum(case t.kind when 'charge' then t.amount when 'payment' then -t.amount else t.amount end), 0) as balance
from debts d
left join transactions t on t.debt_id = d.id
group by d.id;

-- Row-level security
create function is_member(acc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from account_members m where m.account_id = acc and m.user_id = auth.uid());
$$;

alter table accounts enable row level security;
alter table account_members enable row level security;
alter table contacts enable row level security;
alter table debts enable row level security;
alter table transactions enable row level security;
alter table reminders enable row level security;
alter table devices enable row level security;

create policy "members read account" on accounts for select using (is_member(id));
create policy "members update account" on accounts for update using (is_member(id));
create policy "own memberships" on account_members for select using (user_id = auth.uid());
create policy "members manage contacts" on contacts for all using (is_member(account_id)) with check (is_member(account_id));
create policy "members manage debts" on debts for all using (is_member(account_id)) with check (is_member(account_id));
create policy "members manage transactions" on transactions for all
  using (is_member((select account_id from debts where debts.id = debt_id)))
  with check (is_member((select account_id from debts where debts.id = debt_id)));
create policy "members manage reminders" on reminders for all
  using (is_member((select account_id from debts where debts.id = debt_id)))
  with check (is_member((select account_id from debts where debts.id = debt_id)));
create policy "own devices" on devices for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Create an account and make the caller its owner in one step.
create function create_account(p_kind account_kind, p_name text, p_locale text default 'ar')
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into accounts (kind, name, locale) values (p_kind, p_name, p_locale) returning id into new_id;
  insert into account_members (account_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;
