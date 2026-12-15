-- Push reminders for the reminders people set on debts ("Remind me N days before"). Nothing else is sent.
-- The daily-notify Edge Function runs every day at 07:00 UTC (9:00 in Israel in winter, 10:00 in summer).
-- The job proves itself with a random secret that lives only in the database (no dashboard step needed).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.cron_secret (id int primary key default 1 check (id = 1), secret text not null);
insert into private.cron_secret (secret) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;

-- Only the Edge Function (service role) can check the secret.
create or replace function public.cron_secret_matches(p_secret text) returns boolean
language sql stable security definer set search_path = private as $$
  select exists (select 1 from private.cron_secret where secret = p_secret and p_secret <> '');
$$;
revoke execute on function public.cron_secret_matches(text) from public, anon, authenticated;
grant execute on function public.cron_secret_matches(text) to service_role;

select cron.unschedule('dyonee-daily-notify') where exists (select 1 from cron.job where jobname = 'dyonee-daily-notify');
select cron.schedule(
  'dyonee-daily-notify',
  '0 7 * * *',
  $$
  select net.http_post(
    url := 'https://imlfrgsbihsfkavurcaq.supabase.co/functions/v1/daily-notify',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select secret from private.cron_secret where id = 1)),
    body := '{}'::jsonb
  );
  $$
);
