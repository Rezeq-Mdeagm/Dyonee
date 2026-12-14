// Email backups of every account a person can open, as Excel-ready CSV files.
//   {"mode":"now"}  with the person's sign-in token: send them one right away.
//   {"mode":"due"}  from the daily job: send everyone whose backup is due. Safe to call again; nothing due, nothing sent.
// Needs two secrets in Supabase → Edge Functions → Secrets: BREVO_API_KEY and BACKUP_FROM_EMAIL (a sender verified in Brevo).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// Self-contained (no shared imports) so it deploys as one small file. Same layout as backupCsv in packages/core.
type Lang = "ar" | "he" | "en" | "ru";
const WORDS: Record<Lang, string[]> = {
  // customer, phone, email, note, currency, balance, due, status, date, type, amount, method, payment note, added, payment, undo, paid, open
  en: ["Customer", "Phone", "Email", "What for", "Currency", "Balance", "Due", "Status", "Date", "Type", "Amount", "Method", "Note", "Debt added", "Payment", "Undo", "Paid in full", "Open"],
  ar: ["الزبون", "الهاتف", "البريد", "مقابل ماذا", "العملة", "الرصيد", "الاستحقاق", "الحالة", "التاريخ", "النوع", "المبلغ", "طريقة الدفع", "ملاحظة", "دين مضاف", "دفعة", "تراجع", "مدفوع بالكامل", "مفتوح"],
  he: ["לקוח", "טלפון", "אימייל", "עבור מה", "מטבע", "יתרה", "תאריך יעד", "סטטוס", "תאריך", "סוג", "סכום", "אמצעי תשלום", "הערה", "חוב נוסף", "תשלום", "ביטול", "שולם במלואו", "פתוח"],
  ru: ["Клиент", "Телефон", "Email", "За что", "Валюта", "Баланс", "Срок", "Статус", "Дата", "Тип", "Сумма", "Способ", "Заметка", "Долг добавлен", "Оплата", "Отмена", "Оплачено", "Открыт"],
};
interface Debt { id: string; title: string; currency: string; due_date: string | null; status: string; balance: number; contact: { name: string; phone: string | null; email: string | null } | null }
interface Tx { debt_id: string; kind: string; amount: number; method: string | null; method_detail: string | null; note: string | null; occurred_at: string; reverses: string | null }

async function loadBackupData(db: SupabaseClient, accountId: string) {
  const d = await db.from("debt_balances").select("id, title, currency, due_date, status, balance, contact:contacts(name, phone, email)").eq("account_id", accountId).order("created_at");
  if (d.error) throw d.error;
  const debts = (d.data ?? []) as unknown as Debt[];
  const txs: Tx[] = [];
  const ids = debts.map((x) => x.id);
  for (let i = 0; i < ids.length; i += 200) {
    const r = await db.from("transactions").select("debt_id, kind, amount, method, method_detail, note, occurred_at, reverses").in("debt_id", ids.slice(i, i + 200)).order("occurred_at");
    if (r.error) throw r.error;
    txs.push(...((r.data ?? []) as Tx[]));
  }
  return { debts, txs };
}

function backupCsv(lang: Lang, accountName: string, debts: Debt[], txs: Tx[], now: Date): string {
  const w = WORDS[lang];
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const money = (m: number) => (m / 100).toFixed(2);
  const byId = new Map(debts.map((d) => [d.id, d]));
  const rows: (string | number)[][] = [
    [`Dyonee · ${accountName}`, now.toISOString().slice(0, 16).replace("T", " ")], [],
    [w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7]],
    ...debts.map((d) => [d.contact?.name ?? "", d.contact?.phone ?? "", d.contact?.email ?? "", d.title, d.currency, money(d.balance), d.due_date ?? "", d.status === "paid" ? w[16] : d.status === "open" ? w[17] : d.status]),
    [],
    [w[8], w[0], w[3], w[9], w[10], w[4], w[11], w[12]],
    ...txs.map((x) => {
      const d = byId.get(x.debt_id);
      return [x.occurred_at.slice(0, 16).replace("T", " "), d?.contact?.name ?? "", d?.title ?? "", x.reverses ? w[15] : x.kind === "payment" ? w[14] : w[13],
        money(x.kind === "payment" ? -x.amount : x.amount), d?.currency ?? "", x.kind === "payment" ? (x.method === "other" && x.method_detail ? x.method_detail : x.method ?? "") : "", x.note ?? ""];
    }),
  ];
  return "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

function backupFileName(accountName: string, now: Date) {
  const safe = accountName.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 40) || "account";
  return `Dyonee backup - ${safe} - ${now.toISOString().slice(0, 10)}.csv`;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const DAYS: Record<string, number> = { daily: 1, weekly: 7, monthly: 30 };

function localHour(tz: string | null): number {
  try { return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz || "Asia/Jerusalem" }).format(new Date())); }
  catch { return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Jerusalem" }).format(new Date())); }
}

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function sendFor(db: SupabaseClient, userId: string, to: string): Promise<void> {
  const { data: members, error } = await db.from("account_members").select("account:accounts(id, name, locale)").eq("user_id", userId);
  if (error) throw error;
  const accounts = (members ?? []).map((m) => (m as unknown as { account: { id: string; name: string; locale: string } }).account).filter(Boolean);
  const now = new Date();
  const attachment = [];
  for (const a of accounts) {
    const { debts, txs } = await loadBackupData(db, a.id);
    const lang: Lang = (["ar", "he", "en", "ru"] as const).find((l) => l === a.locale) ?? "en";
    attachment.push({ name: backupFileName(a.name, now), content: base64(backupCsv(lang, a.name, debts, txs, now)) });
  }
  const day = now.toISOString().slice(0, 10);
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5">
    <p><b>Dyonee backup · ${day}</b></p>
    <p>Attached: ${attachment.length} file(s), one per account. Open them with Excel or Google Sheets.</p>
    <p dir="rtl">نسخة احتياطية من ديوني. الملفات مرفقة، افتحها بـ Excel.</p>
    <p style="color:#888;font-size:13px">To change or stop these emails: Dyonee → Settings → Backup.</p></div>`;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": Deno.env.get("BREVO_API_KEY")!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Dyonee", email: Deno.env.get("BACKUP_FROM_EMAIL") },
      to: [{ email: to }],
      subject: `Dyonee backup - ${day}`,
      htmlContent: html,
      ...(attachment.length ? { attachment } : {}),
    }),
  });
  if (!res.ok) throw new Error(`brevo ${res.status}: ${await res.text()}`);
  await db.from("backup_settings").upsert({ user_id: userId, last_sent_at: now.toISOString() }, { onConflict: "user_id" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!Deno.env.get("BREVO_API_KEY") || !Deno.env.get("BACKUP_FROM_EMAIL")) return json({ error: "not_configured" }, 503);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { mode } = await req.json().catch(() => ({ mode: "due" }));

  if (mode === "now") {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(token);
    const user = u?.user;
    if (!user?.email) return json({ error: "not signed in" }, 401);
    if (user.banned_until && Date.parse(user.banned_until) > Date.now()) return json({ error: "not allowed" }, 403);
    const { data: s } = await db.from("backup_settings").select("email, last_sent_at").eq("user_id", user.id).maybeSingle();
    if (s?.last_sent_at && Date.now() - Date.parse(s.last_sent_at) < 60_000) return json({ error: "backup.tooSoon" }, 429);
    const to = s?.email || user.email;
    try { await sendFor(db, user.id, to); } catch (e) { console.error(e); return json({ error: "send failed" }, 502); }
    return json({ email: to });
  }

  // Hourly job: everyone whose chosen hour it is now (in their time zone) and whose backup is due.
  const { data: due } = await db.from("backup_settings").select("user_id, frequency, email, last_sent_at, send_hour, tz").neq("frequency", "off");
  let sent = 0;
  for (const s of due ?? []) {
    const gap = DAYS[s.frequency] ?? 1;
    if (localHour(s.tz) !== (s.send_hour ?? 8)) continue;
    if (s.last_sent_at && Date.now() - Date.parse(s.last_sent_at) < gap * 86_400_000 - 3 * 3_600_000) continue;
    const { data: u } = await db.auth.admin.getUserById(s.user_id);
    const user = u?.user;
    if (!user || (user.banned_until && Date.parse(user.banned_until) > Date.now())) continue;
    try { await sendFor(db, s.user_id, s.email || user.email!); sent++; } catch (e) { console.error(s.user_id, e); }
  }
  return json({ sent });
});
