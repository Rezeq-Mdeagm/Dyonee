-- Money is saved once, in order, and always adds up.
--   * A tap that is sent twice (lost connection, tapped again) is saved once: each save carries its own key.
--   * Two people saving at the same moment are handled one after the other.
--   * "Paid" or "open" always follows the entries; nobody can set it by hand.
--   * A tab that was paid off and is used again is not "overdue" from its old date.
--   * Undoing a payment also puts back the due date it moved.
--   * A payment or debt can be written down later, with the day it really happened.
-- Apps that are already installed keep working: every new argument is optional.

-- The shops' day, not the server's: between midnight and 2 or 3 in the morning the server is still on yesterday.
create or replace function today_local() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Jerusalem')::date $$;

-- occurred_at is when it happened; recorded_at is when it was typed in.
alter table transactions add column if not exists recorded_at timestamptz;
update transactions set recorded_at = occurred_at where recorded_at is null;
alter table transactions alter column recorded_at set default now(), alter column recorded_at set not null;
-- The due date before and after this entry, when the entry moved it.
alter table transactions add column if not exists due_before date;
alter table transactions add column if not exists due_after date;

-- Sensible sizes for new text (not checked on what is already there).
alter table contacts add constraint contacts_sizes check (length(name) <= 200 and length(coalesce(phone, '')) <= 60 and length(coalesce(email, '')) <= 320) not valid;
alter table debts add constraint debts_title_size check (length(title) <= 500) not valid;
alter table transactions add constraint transactions_text_size check (length(coalesce(note, '')) <= 1000 and length(coalesce(method_detail, '')) <= 200) not valid;
alter table accounts add constraint accounts_name_size check (length(name) <= 200) not valid;

create or replace function private.balance_of(p_debt_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case t.kind when 'charge' then t.amount when 'payment' then -t.amount else t.amount end), 0)::bigint
  from public.transactions t where t.debt_id = p_debt_id;
$$;

-- The debt, for someone who may change it. It stays locked until their change is saved.
create or replace function private.lock_debt(p_debt_id uuid) returns public.debts
language plpgsql security definer set search_path = '' as $$
declare v_account uuid; v_debt public.debts%rowtype;
begin
  select d.account_id into v_account from public.debts d where d.id = p_debt_id;
  if v_account is null or not public.is_member(v_account) then raise exception 'debt.gone'; end if;
  if not public.can_edit(v_account) then raise exception 'not allowed'; end if;
  select * into v_debt from public.debts d where d.id = p_debt_id for update;
  if v_debt.id is null then raise exception 'debt.gone'; end if;
  return v_debt;
end $$;

-- True when this key was already saved on this debt.
create or replace function private.already_saved(p_key uuid, p_debt_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_debt uuid;
begin
  if p_key is null then return false; end if;
  select t.debt_id into v_debt from public.transactions t where t.id = p_key;
  if v_debt is null then return false; end if;
  if v_debt <> p_debt_id then raise exception 'not allowed'; end if;
  return true;
end $$;

create or replace function private.check_entry(p_amount bigint, p_at timestamptz, p_zero_ok boolean default false) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_amount is null or p_amount < 0 or (p_amount = 0 and not p_zero_ok) or p_amount > 9999999999 then raise exception 'common.invalidAmount'; end if;
  if p_at is not null and (p_at > now() + interval '1 day' or p_at < '2000-01-01') then raise exception 'tx.badDate'; end if;
end $$;

-- "Paid" when nothing is owed, "open" otherwise. Runs after every new entry, whoever adds it.
create or replace function private.sync_debt_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status public.debt_status := case when private.balance_of(new.debt_id) <= 0 then 'paid' else 'open' end;
begin
  update public.debts d set status = v_status where d.id = new.debt_id and d.status <> 'cancelled' and d.status is distinct from v_status;
  return null;
end $$;
drop trigger if exists transactions_sync_status on transactions;
create trigger transactions_sync_status after insert or update of debt_id, kind, amount on transactions
  for each row execute function private.sync_debt_status();

revoke all on function private.balance_of(uuid), private.lock_debt(uuid), private.already_saved(uuid, uuid),
  private.check_entry(bigint, timestamptz, boolean), private.sync_debt_status() from public, anon, authenticated;

-- A payment. More than the balance is kept as credit. Returns what is still owed.
drop function if exists record_payment(uuid, bigint, text, text, text);
create function record_payment(
  p_debt_id uuid, p_amount bigint, p_method text default 'cash', p_note text default null, p_method_detail text default null,
  p_at timestamptz default null, p_key uuid default null
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_debt public.debts%rowtype;
  v_today date := public.today_local();
  v_balance bigint;
  v_due date;
begin
  perform private.check_entry(p_amount, p_at);
  v_debt := private.lock_debt(p_debt_id);
  if private.already_saved(p_key, p_debt_id) then return private.balance_of(p_debt_id); end if;
  v_balance := private.balance_of(p_debt_id) - p_amount;
  -- On a monthly debt a payment moves the due date to the next month, at most one month past the next upcoming due day.
  v_due := v_debt.due_date;
  if v_debt.status <> 'cancelled' and v_debt.repeat_day is not null and v_balance > 0
     and (v_debt.due_date is null or v_debt.due_date <= public.next_repeat_date(v_today, v_debt.repeat_day)) then
    v_due := public.day_in_month((coalesce(v_debt.due_date, v_today) + interval '1 month')::date, v_debt.repeat_day);
    update public.debts set due_date = v_due where id = p_debt_id;
  end if;
  insert into public.transactions (id, debt_id, kind, amount, method, method_detail, note, occurred_at, created_by, due_before, due_after)
  values (coalesce(p_key, gen_random_uuid()), p_debt_id, 'payment', p_amount, p_method,
    case when p_method = 'other' then nullif(btrim(coalesce(p_method_detail, '')), '') end, nullif(btrim(coalesce(p_note, '')), ''),
    coalesce(p_at, now()), auth.uid(), v_debt.due_date, v_due);
  return v_balance;
end $$;

-- More debt for the same customer. Returns what is owed now.
drop function if exists add_charge(uuid, bigint, text);
create function add_charge(
  p_debt_id uuid, p_amount bigint, p_note text default null, p_at timestamptz default null, p_key uuid default null
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_debt public.debts%rowtype;
  v_today date := public.today_local();
  v_before bigint;
  v_due date;
begin
  perform private.check_entry(p_amount, p_at);
  v_debt := private.lock_debt(p_debt_id);
  if private.already_saved(p_key, p_debt_id) then return private.balance_of(p_debt_id); end if;
  v_before := private.balance_of(p_debt_id);
  -- Nothing was owed, so an old due date belongs to what was already paid. A monthly tab starts from its next day; a one-time date is cleared.
  v_due := v_debt.due_date;
  if v_before <= 0 and v_before + p_amount > 0 and v_debt.due_date < v_today then
    v_due := case when v_debt.repeat_day is not null then public.next_repeat_date(v_today, v_debt.repeat_day) end;
    update public.debts set due_date = v_due where id = p_debt_id;
  end if;
  insert into public.transactions (id, debt_id, kind, amount, note, occurred_at, created_by, due_before, due_after)
  values (coalesce(p_key, gen_random_uuid()), p_debt_id, 'charge', p_amount, nullif(btrim(coalesce(p_note, '')), ''),
    coalesce(p_at, now()), auth.uid(), v_debt.due_date, v_due);
  return v_before + p_amount;
end $$;

-- Undo an entry with a new one that cancels it. Undoing twice is the same as undoing once.
create or replace function undo_transaction(p_tx_id uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_tx public.transactions%rowtype;
  v_debt public.debts%rowtype;
begin
  select * into v_tx from public.transactions t where t.id = p_tx_id;
  if v_tx.id is null then raise exception 'debt.gone'; end if;
  v_debt := private.lock_debt(v_tx.debt_id);
  if v_tx.reverses is not null then raise exception 'undo_of_undo'; end if;
  if exists (select 1 from public.transactions t where t.reverses = p_tx_id) then return private.balance_of(v_tx.debt_id); end if;
  -- Put the due date back too, unless someone changed it since.
  if v_tx.due_before is distinct from v_tx.due_after and v_debt.due_date is not distinct from v_tx.due_after then
    update public.debts set due_date = v_tx.due_before where id = v_tx.debt_id;
  end if;
  insert into public.transactions (debt_id, kind, amount, reverses, created_by)
  values (v_tx.debt_id, 'adjustment', case v_tx.kind when 'payment' then v_tx.amount else -v_tx.amount end, v_tx.id, auth.uid());
  return private.balance_of(v_tx.debt_id);
end $$;

-- A new debt, for a new or an existing customer. Amount 0 adds a customer who owes nothing yet.
drop function if exists add_debt(uuid, text, text, debt_direction, text, bigint, date, uuid, smallint, smallint, text, text);
create function add_debt(
  p_account_id uuid, p_contact_name text, p_contact_phone text, p_direction debt_direction, p_title text, p_amount bigint,
  p_due_date date default null, p_contact_id uuid default null, p_repeat_day smallint default null, p_remind_days smallint default null,
  p_contact_email text default null, p_currency text default null, p_at timestamptz default null, p_key uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_contact uuid := p_contact_id;
  v_debt uuid := coalesce(p_key, gen_random_uuid());
  v_account uuid;
begin
  perform private.check_entry(p_amount, p_at, true);
  if not public.can_edit(p_account_id) then raise exception 'not allowed'; end if;
  if p_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_key::text, 0)); -- the same tap sent twice waits here, then finds the first one
    select d.account_id into v_account from public.debts d where d.id = p_key;
    if v_account = p_account_id then return p_key; end if;
    if v_account is not null then raise exception 'not allowed'; end if;
  end if;
  if v_contact is null then
    if btrim(coalesce(p_contact_name, '')) = '' then raise exception 'common.nameRequired'; end if;
    insert into public.contacts (account_id, name, phone, email)
    values (p_account_id, btrim(p_contact_name), nullif(btrim(coalesce(p_contact_phone, '')), ''), nullif(lower(btrim(coalesce(p_contact_email, ''))), ''))
    returning id into v_contact;
  end if;
  insert into public.debts (id, account_id, contact_id, direction, title, currency, due_date, repeat_day, remind_days)
  values (v_debt, p_account_id, v_contact, p_direction, btrim(coalesce(p_title, '')), coalesce(upper(p_currency), 'ILS'),
    case when p_due_date is null and p_repeat_day is not null then public.next_repeat_date(public.today_local(), p_repeat_day) else p_due_date end,
    p_repeat_day, p_remind_days);
  if p_amount > 0 then
    insert into public.transactions (debt_id, kind, amount, occurred_at, created_by) values (v_debt, 'charge', p_amount, coalesce(p_at, now()), auth.uid());
  end if;
  return v_debt;
end $$;

-- Edit a debt and its customer. A monthly debt keeps its due date unless the day itself changes.
create or replace function update_debt(
  p_debt_id uuid, p_title text, p_due_date date, p_contact_name text, p_contact_phone text,
  p_repeat_day smallint default null, p_remind_days smallint default null, p_contact_email text default null, p_currency text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_old public.debts%rowtype; v_due date := p_due_date;
begin
  if btrim(coalesce(p_contact_name, '')) = '' then raise exception 'common.nameRequired'; end if;
  v_old := private.lock_debt(p_debt_id);
  if v_due is null and p_repeat_day is not null then
    v_due := case when v_old.repeat_day is not distinct from p_repeat_day and v_old.due_date is not null
      then v_old.due_date else public.next_repeat_date(public.today_local(), p_repeat_day) end;
  end if;
  update public.debts set title = btrim(coalesce(p_title, '')), due_date = v_due, repeat_day = p_repeat_day, remind_days = p_remind_days,
    currency = coalesce(upper(p_currency), currency)
  where id = p_debt_id;
  update public.contacts set name = btrim(p_contact_name), phone = nullif(btrim(coalesce(p_contact_phone, '')), ''),
    email = nullif(lower(btrim(coalesce(p_contact_email, ''))), '')
  where id = v_old.contact_id;
end $$;

-- From here on, money and customers are changed only through the functions above, which check who you are and keep the numbers right.
-- What stays open: a customer's photo, an account's name and settings, and deleting (which the next migration turns into "move to trash").
revoke insert, update, delete on transactions from authenticated;
revoke insert, update on debts from authenticated;
revoke insert, update on contacts from authenticated;
grant update (photo_path) on contacts to authenticated;
revoke insert, update, delete on accounts from authenticated;
grant update (name, currency, locale) on accounts to authenticated;
revoke insert, update, delete on reminders from authenticated;
drop policy if exists "editors add transactions" on transactions;
drop policy if exists "editors add debts" on debts;
drop policy if exists "editors change debts" on debts;
drop policy if exists "editors add contacts" on contacts;

revoke all on function
  record_payment(uuid, bigint, text, text, text, timestamptz, uuid), add_charge(uuid, bigint, text, timestamptz, uuid), undo_transaction(uuid),
  add_debt(uuid, text, text, debt_direction, text, bigint, date, uuid, smallint, smallint, text, text, timestamptz, uuid),
  update_debt(uuid, text, date, text, text, smallint, smallint, text, text), today_local()
from public, anon;
grant execute on function
  record_payment(uuid, bigint, text, text, text, timestamptz, uuid), add_charge(uuid, bigint, text, timestamptz, uuid), undo_transaction(uuid),
  add_debt(uuid, text, text, debt_direction, text, bigint, date, uuid, smallint, smallint, text, text, timestamptz, uuid),
  update_debt(uuid, text, date, text, text, smallint, smallint, text, text), today_local()
to authenticated;
