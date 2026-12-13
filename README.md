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

## Run it

```bash
npm install
cp .env.example apps/web/.env.local   # fill in Supabase keys when ready
npm run web       # http://localhost:3000
npm run mobile    # scan the QR code with Expo Go
npm test          # shared logic tests
```

## Roadmap

1. Sign-in (phone or email), create a shop or personal account
2. Contacts, debts, payments: add, edit, history
3. Push notifications: due soon, overdue, payment received, daily summary (scheduled Supabase function)
4. Insights: charts, debt age, top debtors
5. SMS / WhatsApp reminders to customers, staff accounts for shops
