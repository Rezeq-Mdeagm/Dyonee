// Email backups of every account a person can open, as Excel-ready CSV files.
//   {"mode":"now"}  with the person's sign-in token: send them one right away.
//   {"mode":"due"}  from the daily job: send everyone whose backup is due. Safe to call again; nothing due, nothing sent.
// Needs two secrets in Supabase → Edge Functions → Secrets: BREVO_API_KEY and BACKUP_FROM_EMAIL (a sender verified in Brevo).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { backupCsv, backupFileName, loadBackupData } from "../../../packages/core/src/backup.ts";
import { isLocale } from "../../../packages/core/src/i18n/index.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const DAYS: Record<string, number> = { daily: 1, weekly: 7, monthly: 30 };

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
    const locale = isLocale(a.locale) ? a.locale : "en";
    attachment.push({ name: backupFileName(a.name, now), content: base64(backupCsv(locale, a.name, debts, txs, now)) });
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

  // Daily job: everyone whose backup is due (a couple of hours early is fine, so the time of day doesn't drift).
  const { data: due } = await db.from("backup_settings").select("user_id, frequency, email, last_sent_at").neq("frequency", "off");
  let sent = 0;
  for (const s of due ?? []) {
    const gap = DAYS[s.frequency] ?? 1;
    if (s.last_sent_at && Date.now() - Date.parse(s.last_sent_at) < gap * 86_400_000 - 3 * 3_600_000) continue;
    const { data: u } = await db.auth.admin.getUserById(s.user_id);
    const user = u?.user;
    if (!user || (user.banned_until && Date.parse(user.banned_until) > Date.now())) continue;
    try { await sendFor(db, s.user_id, s.email || user.email!); sent++; } catch (e) { console.error(s.user_id, e); }
  }
  return json({ sent });
});
