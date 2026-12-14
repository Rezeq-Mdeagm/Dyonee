-- The per-person email backup was removed from the app; stop its hourly job.
select cron.unschedule('dyonee-backups') where exists (select 1 from cron.job where jobname = 'dyonee-backups');
