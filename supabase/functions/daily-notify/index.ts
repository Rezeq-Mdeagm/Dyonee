// Debt reminders by push notification. Only the reminders people set on a debt ("Remind me N days before")
// are sent: on the day that is N days before the due date, every member of the account with the app gets one.
// No daily summary and no overdue repeats.
// Runs from pg_cron (see supabase/migrations/0026_safer_invites.sql), which sends the secret kept in private.cron_secret.
// Safe to call more than once a day: a reminder is written in the reminders table once it was really sent, and then never
// sent again. The second run of the day so only sends what the first one couldn't.
// It also removes photo files whose customer is gone for good, because SQL may not delete files.
// Self-contained (no shared imports) so it deploys as one small file. Tests: supabase/tests/daily-notify.test.mjs
import { createClient } from "npm:@supabase/supabase-js@2";

type Lang = "ar" | "he" | "en" | "ru";
const LANGS: Lang[] = ["ar", "he", "en", "ru"];

const TEXT: Record<Lang, { today: string; tomorrow: string; two: string; days: string; many: string; body: string }> = {
  en: { today: "{name}: payment due today", tomorrow: "{name}: payment due tomorrow", two: "{name}: payment due in 2 days", days: "{name}: payment due in {days} days", many: "{name}: payment due in {days} days", body: "{amount} due on {date}" },
  ar: { today: "{name}: دفعة مستحقة اليوم", tomorrow: "{name}: دفعة مستحقة غداً", two: "{name}: دفعة مستحقة خلال يومين", days: "{name}: دفعة مستحقة خلال {days} أيام", many: "{name}: دفعة مستحقة خلال {days} يوماً", body: "{amount} مستحق بتاريخ {date}" },
  he: { today: "{name}: תשלום היום", tomorrow: "{name}: תשלום מחר", two: "{name}: תשלום בעוד יומיים", days: "{name}: תשלום בעוד {days} ימים", many: "{name}: תשלום בעוד {days} ימים", body: "{amount} לתשלום ב-{date}" },
  ru: { today: "{name}: платёж сегодня", tomorrow: "{name}: платёж завтра", two: "{name}: платёж через 2 дн.", days: "{name}: платёж через {days} дн.", many: "{name}: платёж через {days} дн.", body: "{amount} к оплате {date}" },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

function money(minor: number, currency: string, lang: Lang) {
  return new Intl.NumberFormat(`${lang}-u-nu-latn`, { style: "currency", currency, minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
}

function shortDate(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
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

/** Supabase answers with at most 1,000 rows at a time and says nothing about the rest. */
async function all<T>(part: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await part(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    const got = (data ?? []) as T[];
    rows.push(...got);
    if (got.length < 1000) return rows;
  }
}
const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

interface DebtInfo { id: string; account_id: string; due_date: string; remind_days: number; balance: number; currency: string; contact: { name: string } | null }
interface Message { to: string; title: string; body: string; data: Record<string, string>; sound: "default"; channelId: "debts" }
interface Ticket { status: "ok" | "error"; message?: string; details?: { error?: string } }

/** Hands up to 100 messages to Expo and returns its answer for each one, in the same order. Tries once more when Expo is busy. */
async function push(messages: Message[], again = true): Promise<Ticket[]> {
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(messages),
    });
    if (res.ok) return ((await res.json()) as { data: Ticket[] }).data;
    if (!again || (res.status !== 429 && res.status < 500)) throw new Error(`Expo answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  } catch (e) {
    if (!again) { console.error("push failed:", (e as Error).message); return messages.map(() => ({ status: "error" as const })); }
  }
  await new Promise((r) => setTimeout(r, 1500));
  return push(messages, false);
}

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { db: { schema: "public" } });
  const { data: secret } = await db.rpc("cron_secret_matches", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (secret !== true) return new Response("forbidden", { status: 403 });

  const result = { reminders: 0, sent: 0, failed: 0, photosRemoved: 0 };
  try {
    const { data: files } = await db.rpc("orphan_photos");
    const names = (files ?? []) as string[];
    for (const part of chunks(names, 100)) {
      const { error } = await db.storage.from("contact-photos").remove(part);
      if (!error) result.photosRemoved += part.length;
    }

    const today = todayIsrael();
    // Debts whose reminder day is today: due_date - remind_days = today. Reminders are at most 60 days ahead.
    const open = await all<DebtInfo>((from, to) => db
      .from("debt_balances")
      .select("id, account_id, due_date, remind_days, balance, currency, contact:contacts(name)")
      .eq("status", "open")
      .gt("balance", 0)
      .not("remind_days", "is", null)
      .gte("due_date", today)
      .lte("due_date", addDays(today, 60))
      .order("id").range(from, to));
    const due = open.filter((d) => addDays(d.due_date, -d.remind_days) === today);
    if (due.length === 0) return Response.json(result);

    // Send each reminder once: skip the ones that were already sent today.
    const done = new Set<string>();
    for (const part of chunks(due.map((d) => d.id), 200)) {
      const rows = await all<{ debt_id: string }>((from, to) => db.from("reminders").select("debt_id").eq("channel", "push").eq("send_at", today).in("debt_id", part).order("id").range(from, to));
      for (const r of rows) done.add(r.debt_id);
    }
    const todo = due.filter((d) => !done.has(d.id));

    // The people of each account, and their phones.
    const members = new Map<string, string[]>();
    for (const part of chunks([...new Set(todo.map((d) => d.account_id))], 200)) {
      const rows = await all<{ account_id: string; user_id: string }>((from, to) => db.from("account_members").select("account_id, user_id").in("account_id", part).order("account_id").order("user_id").range(from, to));
      for (const r of rows) members.set(r.account_id, [...(members.get(r.account_id) ?? []), r.user_id]);
    }
    const phones = new Map<string, { push_token: string; locale: string }[]>();
    for (const part of chunks([...new Set([...members.values()].flat())], 200)) {
      const rows = await all<{ user_id: string; push_token: string; locale: string }>((from, to) => db.from("devices").select("user_id, push_token, locale").in("user_id", part).order("id").range(from, to));
      for (const r of rows) phones.set(r.user_id, [...(phones.get(r.user_id) ?? []), r]);
    }

    const messages = todo.flatMap((d) => (members.get(d.account_id) ?? []).flatMap((u) => phones.get(u) ?? []).map((phone): Message => {
      const lang: Lang = LANGS.includes(phone.locale as Lang) ? (phone.locale as Lang) : "ar";
      const tx = TEXT[lang], days = d.remind_days, name = d.contact?.name ?? "";
      return {
        to: phone.push_token,
        title: fill(days === 0 ? tx.today : days === 1 ? tx.tomorrow : days === 2 ? tx.two : days <= 10 ? tx.days : tx.many, { name, days }),
        body: fill(tx.body, { amount: money(d.balance, d.currency, lang), date: shortDate(d.due_date, lang) }),
        data: { debtId: d.id }, sound: "default", channelId: "debts",
      };
    }));

    // Expo takes up to 100 messages at a time. Each part is written down before the next one is sent, so a crash halfway repeats nothing.
    const written = new Set<string>();
    for (const part of chunks(messages, 100)) {
      const tickets = await push(part);
      const gone: string[] = [], arrived = new Set<string>();
      part.forEach((m, i) => {
        const ticket = tickets[i];
        if (ticket?.status === "ok") { result.sent++; if (!written.has(m.data.debtId!)) arrived.add(m.data.debtId!); return; }
        result.failed++;
        // The app was removed from that phone.
        if (ticket?.details?.error === "DeviceNotRegistered") gone.push(m.to);
        else if (ticket?.message) console.error("push refused:", ticket.message);
      });
      if (arrived.size) {
        await db.from("reminders").insert([...arrived].map((id) => ({ debt_id: id, channel: "push", send_at: today, sent_at: new Date().toISOString() })));
        arrived.forEach((id) => written.add(id));
      }
      if (gone.length) await db.from("devices").delete().in("push_token", gone);
    }
    result.reminders = written.size;
    return Response.json(result);
  } catch (e) {
    console.error("daily-notify:", (e as Error).message);
    return Response.json({ ...result, error: (e as Error).message }, { status: 500 });
  }
});
