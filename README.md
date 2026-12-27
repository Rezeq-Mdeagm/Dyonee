# Dyonee · ديوني

A debt manager for two kinds of users:

- **Shops** tracking what customers owe them.
- **Individuals** tracking what they owe other people, shops and places.

Mobile app (iOS and Android), website and web dashboard, in **Arabic, Hebrew, English and Russian**, with right-to-left layouts for Arabic and Hebrew. Default currency is ILS (₪).

## What it looks like

On a computer:

![Overview: what customers owe, what is late and what is due soon](docs/images/computer-overview.png)

| Insights, in dark mode | History of all customers |
| --- | --- |
| ![Insights in dark mode](docs/images/computer-insights.png) | ![History with filters and undo](docs/images/computer-history.png) |

On a phone:

| Overview (Arabic) | One customer (Arabic) | Insights (Hebrew) | Customers (English, dark) |
| --- | --- | --- | --- |
| ![Overview in Arabic](docs/images/phone-overview.png) | ![One customer in Arabic](docs/images/phone-customer.png) | ![Insights in Hebrew](docs/images/phone-insights.png) | ![Customer list in dark mode](docs/images/phone-dark.png) |

The pictures show the website, with made-up customers and amounts.

## Layout

| Folder | What it is |
| --- | --- |
| `packages/core` | Shared TypeScript: data types, money math, translations, app name |
| `apps/mobile` | Expo (React Native) app with push notifications |
| `apps/web` | Next.js website and web dashboard |
| `supabase/migrations` | Postgres schema with row-level security |
| `supabase/functions` | `daily-notify`: debt reminders by push, and clean-up of photos without a customer |
| `supabase/tests` | Tests of the database rules, on a local Postgres |

The app name is set in one place: `packages/core/src/brand.ts` (plus `apps/mobile/app.json` for the store name).

The colors for light and dark are in `apps/web/app/globals.css` and, with the same names, in `apps/mobile/lib/theme.ts`. `npm test` fails
when the two differ or when something would be hard to read.

## Supabase setup

Database: the files in `supabase/migrations`, in order. **Apply new ones before the website that needs them goes live:**
older versions of the website and the Android app keep working on a newer database, and the other way round new features
would only say that the database needs an update.

How money is kept right:

- Entries are never changed or removed. Undo adds an entry that cancels the old one.
- Money is written only through the functions `add_debt`, `add_charge`, `record_payment` and `undo_transaction`. Each save
  carries its own key, so a tap that is sent twice is saved once, and simultaneous saves wait for each other.
- "Paid" or "open" follows from the entries by itself. Amounts are whole agorot (or cents), and currencies are never mixed.
- Deleting moves to the trash for 30 days. `account_activity` shows who did what.

**Authentication → URL Configuration → Redirect URLs** must include:
`https://dyonee.vercel.app/**`, the Vercel preview URLs, `dyonee://**` (Android app) and `exp://**` (Expo Go).

**Email + password:** Authentication → Sign In / Providers → Email. While Supabase's built-in email is used,
**Confirm email** is off, so new accounts can sign in right away. That also means anyone can sign up with an address that
isn't theirs. Turn it back on as soon as custom SMTP is set up. Until then, invites to share an account need the code from the
link the owner sends. On the Pro plan, also switch on **Prevent use of leaked passwords** there.

**Google sign-in:**
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project, then **APIs & Services → OAuth consent screen**: External, app name Dyonee, your email. Publish it.
2. **Credentials → Create credentials → OAuth client ID → Web application**. Authorized redirect URI:
   `https://imlfrgsbihsfkavurcaq.supabase.co/auth/v1/callback`
3. Copy the Client ID and Client secret into Supabase → Authentication → Sign In / Providers → **Google**, enable it, save.
4. The Android app signs in with the Google accounts on the phone, without a browser. For that Google has to know the app: in the
   **same** Google Cloud project, **Create credentials → OAuth client ID → Android**, package name `com.dyonee.app`, and the SHA-1
   of the key the app is signed with. For the test key that is `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. Nothing has to be copied from it.
   `googleWebClientId` in `apps/mobile/app.json` stays the ID of the **web** client from step 2. Without the Android client,
   or with another signing key, the app opens the browser instead.

**Reminders:** the Android app shows the reminders of its own debts by itself, without any setup, at 09:00 on the day chosen under "Reminder" (Settings has a test button). For push (which also covers
debts that someone else added meanwhile), the app needs an Expo project number: run `npx eas init` in `apps/mobile`, which
writes `extra.eas.projectId` in `app.json`, add the Firebase key with `npx eas credentials`, and build the app again. The
sending side is `supabase/functions/daily-notify` (deploy: `supabase functions deploy daily-notify --no-verify-jwt`).

## Deploys

- **Website:** Vercel deploys every push to `main` automatically.
- **Android app:** GitHub Actions builds `Dyonee.apk` on every push to `main` that changes the app (Actions tab → latest run →
  Artifacts). It is signed with a public test key until you add your own, see [Signing key](#signing-key).
- **Checks** (`.github/workflows/ci.yml`) run on every pull request and on `main`: lint, types, all tests, website build.
- **Database backup** every night (`.github/workflows/db-backup.yml`). Set the secret `BACKUP_PASSPHRASE` so it is encrypted;
  see `docs/restore-backup.md`.

## Signing key

Android installs an update only if it is signed with the same key as the app on the phone. Until you add your own key, the app
is signed with React Native's test key. That key is public, so anyone could build an "update" that phones accept. Once, on your
computer (needs Java):

```bash
keytool -genkeypair -keystore dyonee.keystore -alias dyonee -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 dyonee.keystore > keystore.txt   # Mac: base64 -i dyonee.keystore -o keystore.txt
                                            # Windows PowerShell: [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\dyonee.keystore")) > keystore.txt
```

On GitHub (Settings → Secrets and variables → Actions) add `ANDROID_KEYSTORE` with the text from `keystore.txt`, and
`ANDROID_KEYSTORE_PASSWORD` with the password you chose. Then start the Android workflow by hand. Keep `dyonee.keystore` and its
password in a safe place, never in this repository: without them no later update can be installed. Also add an Android client
with the new key's SHA-1 (`keytool -list -v -keystore dyonee.keystore`) in Google Cloud, see Google sign-in. Because the key changes,
everyone has to remove the old app from their phone once. Their data is online and stays.

## Run it

```bash
npm install
cp .env.example apps/web/.env.local   # fill in Supabase keys when ready
npm run web       # http://localhost:3000
npm run mobile    # scan the QR code with Expo Go
npm test          # shared logic
npm run test:db   # database rules; needs a local Postgres (see supabase/tests/db.mjs), never the live one
npm run lint && npm run typecheck
```

## Roadmap

Done: email + password and Google sign-in, dark/light mode, search/filters/export, edit, add to existing debt, shop and personal accounts, add debt, record payment, the history of one customer and of all of them, WhatsApp/SMS reminder links, insights, daily push notifications, staff accounts, trash and activity.

Next: automatic SMS/WhatsApp sending, export to PDF, app store builds.
