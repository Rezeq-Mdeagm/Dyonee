# Dyonee · ديوني

A debt manager for two kinds of users:

- **Shops** tracking what customers owe them.
- **Individuals** tracking what they owe other people, shops and places.

Mobile app (iOS and Android), website and web dashboard, in **Arabic, Hebrew, English and Russian**, with right-to-left layouts for Arabic and Hebrew. Default currency is ILS (₪).

## Layout

| Folder | What it is |
| --- | --- |
| `packages/core` | Shared TypeScript: data types, money math, translations, app name |
| `apps/mobile` | Expo (React Native) app with push notifications |
| `apps/web` | Next.js website and web dashboard |
| `supabase/migrations` | Postgres schema with row-level security |

The app name is set in one place: `packages/core/src/brand.ts` (plus `apps/mobile/app.json` for the store name).

## Supabase setup

Database: the files in `supabase/migrations` (already applied to the live project).

**Authentication → URL Configuration → Redirect URLs** must include:
`https://dyonee.vercel.app/**`, the Vercel preview URLs, `dyonee://**` (Android app) and `exp://**` (Expo Go).

**Email + password:** Authentication → Sign In / Providers → Email. While Supabase's built-in email is used,
turn off **Confirm email** so new accounts can sign in right away (turn it back on after custom SMTP is set up).

**Google sign-in:**
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project, then **APIs & Services → OAuth consent screen**: External, app name Dyonee, your email. Publish it.
2. **Credentials → Create credentials → OAuth client ID → Web application**. Authorized redirect URI:
   `https://imlfrgsbihsfkavurcaq.supabase.co/auth/v1/callback`
3. Copy the Client ID and Client secret into Supabase → Authentication → Sign In / Providers → **Google**, enable it, save.

Daily push notifications (optional, needs the Supabase CLI): deploy `supabase/functions/daily-notify`, then follow the steps at the top of `supabase/migrations/0003_schedule.sql`.

## Deploys

- **Website:** Vercel deploys every push to `main` automatically.
- **Android app:** GitHub Actions builds `Dyonee.apk` on every push that changes the app (Actions tab → latest run → Artifacts).

## Run it

```bash
npm install
cp .env.example apps/web/.env.local   # fill in Supabase keys when ready
npm run web       # http://localhost:3000
npm run mobile    # scan the QR code with Expo Go
npm test          # shared logic tests
```

## Roadmap

Done: email + password and Google sign-in, dark/light mode, search/filters/export, edit/delete, add to existing debt, shop and personal accounts, add debt, record payment, history, WhatsApp/SMS reminder links, insights, daily push notifications, live statement links for customers, WhatsApp payment receipts, customer import.

Next: edit and delete debts, customer list with search, staff accounts for shops, automatic SMS/WhatsApp sending, export to Excel/PDF, app store builds.
