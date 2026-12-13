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

## Set up the database (once)

In your Supabase project, open **SQL Editor**, paste each file below and press **Run**, in this order:

1. `supabase/migrations/0001_init.sql`
2. `supabase/migrations/0002_debt_functions.sql`

Sign-in uses an emailed link. In **Authentication → URL Configuration**:

- **Site URL**: your website address (for now `http://localhost:3000`)
- **Redirect URLs**: add
  - `http://localhost:3000/**` (website while developing; add your real domain later, e.g. `https://yourdomain.com/**`)
  - `dyonee://**` (installed phone app)
  - `exp://**` (testing in Expo Go)

Before launch, set up custom SMTP (for example Resend) so emails come from your own address and there is no hourly email limit.

Daily push notifications (optional, needs the Supabase CLI): deploy `supabase/functions/daily-notify`, then follow the steps at the top of `supabase/migrations/0003_schedule.sql`.

## Run it

```bash
npm install
cp .env.example apps/web/.env.local   # fill in Supabase keys when ready
npm run web       # http://localhost:3000
npm run mobile    # scan the QR code with Expo Go
npm test          # shared logic tests
```

## Roadmap

Done: email-code sign-in, shop and personal accounts, add debt, record payment, history, WhatsApp/SMS reminder links, insights, daily push notifications.

Next: edit and delete debts, customer list with search, staff accounts for shops, automatic SMS/WhatsApp sending, export to Excel/PDF, app store builds.
