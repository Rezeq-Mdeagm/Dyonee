-- Superseded by 0021_debt_reminders.sql, which deploys the schedule with its own secret. Kept for history.
-- Run the daily-notify Edge Function every day at 09:00 Israel time (07:00 UTC in winter).
-- Before running this file:
--   1. Deploy the function:  supabase functions deploy daily-notify --no-verify-jwt
--   2. Pick any long random string as CRON_SECRET and set it:  supabase secrets set CRON_SECRET=...
--   3. Replace YOUR-CRON-SECRET below with the same string.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'dyonee-daily-notify',
  '0 7 * * *',
  $$
  select net.http_post(
    url := 'https://imlfrgsbihsfkavurcaq.supabase.co/functions/v1/daily-notify',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', 'YOUR-CRON-SECRET'),
    body := '{}'::jsonb
  );
  $$
);
