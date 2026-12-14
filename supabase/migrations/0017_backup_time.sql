-- Let people pick the hour their automatic backup is sent, in their own time zone.
alter table backup_settings add column if not exists send_hour smallint not null default 8 check (send_hour between 0 and 23);
alter table backup_settings add column if not exists tz text not null default 'Asia/Jerusalem';

-- Check every hour instead of once a day; the function sends only to people whose hour it is.
select cron.unschedule('dyonee-backups') where exists (select 1 from cron.job where jobname = 'dyonee-backups');
select cron.schedule('dyonee-backups', '0 * * * *', $$
  select net.http_post(
    url := 'https://imlfrgsbihsfkavurcaq.supabase.co/functions/v1/send-backups',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := '{"mode":"due"}'::jsonb
  );
$$);
