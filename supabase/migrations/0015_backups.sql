-- Automatic email backups. Each person picks how often; a daily job sends the ones that are due.
create table if not exists backup_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  frequency text not null default 'off' check (frequency in ('off', 'daily', 'weekly', 'monthly')),
  email text check (email is null or email like '%_@_%'),
  last_sent_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table backup_settings enable row level security;
drop policy if exists "own backup settings" on backup_settings;
create policy "own backup settings" on backup_settings for all
  using (user_id = auth.uid() and not is_suspended()) with check (user_id = auth.uid() and not is_suspended());
grant select, insert, update on backup_settings to authenticated;

-- Every day at 05:00 UTC (7 or 8 in the morning in Israel). The function only sends backups that are due,
-- so it needs no secret: calling it again sends nothing new.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('dyonee-backups') where exists (select 1 from cron.job where jobname = 'dyonee-backups');
select cron.schedule('dyonee-backups', '0 5 * * *', $$
  select net.http_post(
    url := 'https://imlfrgsbihsfkavurcaq.supabase.co/functions/v1/send-backups',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := '{"mode":"due"}'::jsonb
  );
$$);
