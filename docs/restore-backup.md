# Restoring a Dyonee database backup

Backups are made every night by the **Database backup** workflow (GitHub → Actions → Database backup).
Each run keeps a file named `dyonee-db-<date>.dump.gpg` for 30 days under **Artifacts**. It is encrypted with the
`BACKUP_PASSPHRASE` secret. (Without that secret the file is a plain `dyonee-db-<date>.dump` that anyone with access to this
repository can read, and the run shows a warning.)

**Keep the passphrase outside GitHub too**, for example in a password manager. GitHub never shows a secret again, and without
the passphrase the backups can't be opened.

What's inside: all accounts, customers, debts, payments and history (`public`), sign-in accounts (`auth`),
and the list of customer photos (`storage`). The photo image files themselves are not included.

## Restore (only if data was lost)

1. Download the artifact from the run you want and unzip it. If the file ends in `.gpg`, unlock it first
   (`gpg` comes with Git for Windows, in Git Bash; it asks for the passphrase):

   ```
   gpg --output dyonee-db-<date>.dump --decrypt dyonee-db-<date>.dump.gpg
   ```

2. Get the database connection string: Supabase → **Connect** → **Session pooler** (fill in the password).
3. Install PostgreSQL 17 tools. In the project folder, take the app's data out of the backup and put it back:

   ```
   pg_restore --data-only --schema=public --file=data.sql dyonee-db-<date>.dump
   psql "<connection string>" --single-transaction -v ON_ERROR_STOP=1 -f docs/restore-backup.sql -f data.sql
   ```

   This replaces everything in the app with the backup's contents, all or nothing: if one line fails, the database stays
   exactly as it was. The tables' rules, who may see what included, are not touched. (Don't use `pg_restore --clean`: it
   takes the tables apart, fails halfway and leaves the rules open.)
4. A backup from before the update of December 2026 has no "written down on" dates, so all entries would get today's.
   Correct that once: `update transactions set recorded_at = occurred_at;`
5. If sign-ins were lost too, they have to go in first: `pg_restore --data-only --schema=auth --file=auth.sql …`, run the
   same way but without `docs/restore-backup.sql`, and only where the `auth` tables are empty. Steps 1 to 4 were rehearsed
   on a test database; this one was not, so try it on a spare project before using it on the real one.

To look inside a backup without touching the live database, use a new empty Supabase project (or a local Postgres): run the
files in `supabase/migrations` there in order, then step 3.

Tip: test a restore into a spare project once, so you know it works before you need it.
