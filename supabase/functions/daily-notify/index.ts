// Daily push notifications: due soon, overdue, and a daily summary.
// Runs once a day (see supabase/migrations/0003_schedule.sql). Uses the service role,
// which Supabase provides to Edge Functions automatically.
import { createClient } from "npm:@supabase/supabase-js@2";
import { formatMoney } from "../../../packages/core/src/money.ts";
import { isLocale, t } from "../../../packages/core/src/i18n/index.ts";
import type { CurrencyCode, Locale } from "../../../packages/core/src/types.ts";

const DUE_SOON_DAYS = 2;
const OVERDUE_REPEAT_DAYS = 3;

interface DebtInfo {
  id: string;
  account_id: string;
  due_date: string;
  balance: number;
  currency: CurrencyCode;
  contact: { name: string } | null;
}

interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  sound: "default";
  channelId: "debts";
}

function isoDay(offset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (secret && req.headers.get("x-cron-secret") !== secret) return new Response("forbidden", { status: 403 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const today = isoDay(0);
  const soon = isoDay(DUE_SOON_DAYS);

  const { data: debts, error } = await db
    .from("debt_balances")
    .select("id, account_id, due_date, balance, currency, contact:contacts(name)")
    .eq("status", "open")
    .gt("balance", 0)
    .not("due_date", "is", null)
    .lte("due_date", soon);
  if (error) return new Response(error.message, { status: 500 });

  const byAccount = new Map<string, DebtInfo[]>();
  for (const d of (debts ?? []) as unknown as DebtInfo[]) {
    const list = byAccount.get(d.account_id) ?? [];
    list.push(d);
    byAccount.set(d.account_id, list);
  }
  if (byAccount.size === 0) return Response.json({ sent: 0 });

  const { data: members } = await db.from("account_members").select("account_id, user_id").in("account_id", [...byAccount.keys()]);
  const userIds = [...new Set((members ?? []).map((m) => m.user_id as string))];
  const { data: devices } = await db.from("devices").select("user_id, push_token, locale").in("user_id", userIds);

  const messages: PushMessage[] = [];
  for (const m of members ?? []) {
    const list = byAccount.get(m.account_id as string) ?? [];
    for (const dev of (devices ?? []).filter((d) => d.user_id === m.user_id)) {
      const locale: Locale = isLocale(dev.locale) ? dev.locale : "ar";
      let overdueCount = 0;
      for (const d of list) {
        const name = d.contact?.name ?? "";
        const amount = formatMoney(d.balance, d.currency, locale);
        const late = daysBetween(d.due_date, today);
        if (d.due_date === soon) {
          messages.push(push(dev.push_token, t(locale, "notify.dueSoonTitle", { name }), t(locale, "notify.dueSoonBody", { amount, date: d.due_date }), d.id));
        } else if (late > 0) {
          overdueCount++;
          // First day overdue, then every few days.
          if (late === 1 || late % OVERDUE_REPEAT_DAYS === 0) {
            messages.push(push(dev.push_token, t(locale, "notify.overdueTitle", { name }), t(locale, "notify.overdueBody", { amount, date: d.due_date }), d.id));
          }
        }
      }
      if (overdueCount > 1) {
        messages.push(push(dev.push_token, t(locale, "notify.dailyTitle"), t(locale, "notify.dailyBody", { count: list.length, overdue: overdueCount }), ""));
      }
    }
  }

  // Expo accepts up to 100 messages per request.
  for (let i = 0; i < messages.length; i += 100) {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
  }
  return Response.json({ sent: messages.length });
});

function push(to: string, title: string, body: string, debtId: string): PushMessage {
  return { to, title, body, data: { debtId }, sound: "default", channelId: "debts" };
}
