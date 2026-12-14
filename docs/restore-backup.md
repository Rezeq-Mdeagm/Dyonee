# Restoring a Dyonee database backup

Backups are made every night by the **Database backup** workflow (GitHub → Actions → Database backup).
Each run keeps a file named `dyonee-db-<date>.dump` for 30 days under **Artifacts**.

What's inside: all accounts, customers, debts, payments and history (`public`), sign-in accounts (`auth`),
and the list of customer photos (`storage`). The photo image files themselves are not included.

## Restore (only if data was lost)

1. Download the artifact from the run you want and unzip it. You get `dyonee-db-<date>.dump`.
2. Get the database connection string: Supabase → **Connect** → **Session pooler** (fill in the password).
3. Install PostgreSQL 17 tools, then restore just the app data first (safest):

   ```
   pg_restore --no-owner --no-privileges --clean --if-exists --schema=public \
     -d "<connection string>" dyonee-db-<date>.dump
   ```

   This replaces the app tables with the backup's contents. Only add `--schema=auth` if sign-ins were lost too.
4. To look inside a backup without touching the live database, restore it into a new empty
   Supabase project (or a local Postgres) instead.

Tip: test a restore into a spare project once, so you know it works before you need it.
