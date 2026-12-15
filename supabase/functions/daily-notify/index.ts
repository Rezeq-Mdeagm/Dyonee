// Debt reminders by push notification. Only the reminders people set on a debt ("Remind me N days before")
// are sent: on the day that is N days before the due date, every member of the account with the app gets one.
// No daily summary and no overdue repeats.
// Runs once a day from pg_cron (see supabase/migrations/0021_debt_reminders.sql), which sends the secret kept in
// private.cron_secret. Safe to call more than once a day: each reminder is logged in the reminders table and sent once.
// Self-contained (no shared imports) so it deploys as one small file.
import { createClient } from "npm:@supabase/supabase-js@2";

type Lang = "ar" | "he" | "en" | "ru";
const LANGS: Lang[] = ["ar", "he", "en", "ru"];

const TEXT: Record<Lang, { today: string; tomorrow: string; days: string; body: string }> = {
  en: { today: "{name}: payment due today", tomorrow: "{name}: payment due tomorrow", days: "{name}: payment due in {days} days", body: "{amount} due on {date}" },
  ar: { today: "{name}: دفعة مستحقة اليوم", tomorrow: "{name}: دفعة مستحقة غداً", days: "{name}: دفعة مستحقة خلال {days} أيام", body: "{amount} مستحق بتاريخ {date}" },
  he: { today: "{name}: תשלום היום", tomorrow: "{name}: תשלום מחר", days: "{name}: תשלום בעוד {days} ימים", body: "{amount} לתשלום ב-{date}" },
  ru: { today: "{name}: платёж сегодня", tomorrow: "{name}: платёж завтра", days: "{name}: платёж через {days} дн.", body: "{amount} к оплате {date}" },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

function money(minor: number, currency: string, lang: Lang) {
  return new Intl.NumberFormat(lang, { style: "currency", currency, minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
}

function shortDate(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
}

/** Today in Israel, as YYYY-MM-DD. */
function todayIsrael(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

interface DebtInfo { id: string; account_id: string; due_date: string; remind_days: number; balance: number; currency: string; contact: { name: string } | null }

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { db: { schema: "public" } });
  const { data: secret } = await db.rpc("cron_secret_matches", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (secret !== true) return new Response("forbidden", { status: 403 });

  const today = todayIsrael();
  // Debts whose reminder day is today: due_date - remind_days = today. Reminders are at most 60 days ahead.
  const { data: rows, error } = await db
    .from("debt_balances")
    .select("id, account_id, due_date, remind_days, balance, currency, contact:contacts(name)")
    .eq("status", "open")
    .gt("balance", 0)
    .not("remind_days", "is", null)
    .gte("due_date", today)
    .lte("due_date", addDays(today, 60));
  if (error) return new Response(error.message, { status: 500 });
  const due = ((rows ?? []) as unknown as DebtInfo[]).filter((d) => addDays(d.due_date, -d.remind_days) === today);
  if (due.length === 0) return Response.json({ sent: 0 });

  // Send each reminder once: skip ones already logged for this debt and due date.
  const { data: logged } = await db.from("reminders").select("debt_id, send_at").eq("channel", "push").in("debt_id", due.map((d) => d.id));
  const done = new Set((logged ?? []).map((r) => `${r.debt_id}|${String(r.send_at).slice(0, 10)}`));
  const todo = due.filter((d) => !done.has(`${d.id}|${today}`));
  if (todo.length === 0) return Response.json({ sent: 0 });

  const accountIds = [...new Set(todo.map((d) => d.account_id))];
  const { data: members } = await db.from("account_members").select("account_id, user_id").in("account_id", accountIds);
  const userIds = [...new Set((members ?? []).map((m) => m.user_id as string))];
  const { data: devices } = userIds.length ? await db.from("devices").select("user_id, push_token, locale").in("user_id", userIds) : { data: [] };

  const messages: { to: string; title: string; body: string; data: Record<string, string>; sound: "default"; channelId: "debts" }[] = [];
  for (const d of todo) {
    const days = d.remind_days;
    const people = (members ?? []).filter((m) => m.account_id === d.account_id).map((m) => m.user_id);
    for (const dev of (devices ?? []).filter((x) => people.includes(x.user_id))) {
      const lang: Lang = LANGS.includes(dev.locale as Lang) ? (dev.locale as Lang) : "ar";
      const tx = TEXT[lang];
      const name = d.contact?.name ?? "";
      messages.push({
        to: dev.push_token,
        title: fill(days === 0 ? tx.today : days === 1 ? tx.tomorrow : tx.days, { name, days }),
        body: fill(tx.body, { amount: money(d.balance, d.currency, lang), date: shortDate(d.due_date, lang) }),
        data: { debtId: d.id }, sound: "default", channelId: "debts",
      });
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
  await db.from("reminders").insert(todo.map((d) => ({ debt_id: d.id, channel: "push", send_at: today, sent_at: new Date().toISOString() })));
  return Response.json({ reminders: todo.length, sent: messages.length });
});
