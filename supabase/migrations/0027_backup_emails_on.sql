-- Scheduled backup emails are wanted again (0018 had stopped them). Checked every hour; the function sends only to people
-- with a row in backup_settings whose chosen hour it is and whose backup is due.
select cron.unschedule('dyonee-backups') where exists (select 1 from cron.job where jobname = 'dyonee-backups');
select cron.schedule('dyonee-backups', '0 * * * *', $$
  select net.http_post(
    url := 'https://imlfrgsbihsfkavurcaq.supabase.co/functions/v1/send-backups',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := '{"mode":"due"}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
