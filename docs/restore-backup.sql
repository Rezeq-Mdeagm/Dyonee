-- The first half of a restore: see restore-backup.md. Run it only together with the backup's data, in one transaction.
-- Triggers rest meanwhile, so everything comes back exactly as it was saved.
set session_replication_role = replica;
-- Empty the app's own tables. The rows from the backup follow right after; if anything fails, all of it is taken back.
do $$ begin
  execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') from pg_tables where schemaname = 'public');
end $$;
