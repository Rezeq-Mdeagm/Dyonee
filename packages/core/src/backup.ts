import type { SupabaseClient } from "@supabase/supabase-js";
import { t, type MessageKey } from "./i18n/index.ts";
import { rowsToCsv } from "./lists.ts";
import type { CurrencyCode, Locale } from "./types.ts";

/** The smallest shape a backup needs, so the server can fill it straight from the database too. */
export interface BackupDebt {
  id: string;
  title: string;
  currency: CurrencyCode;
  due_date: string | null;
  status: string;
  balance: number;
  contact: { name: string; phone: string | null; email?: string | null } | null;
}
export interface BackupTx {
  debt_id: string;
  kind: string;
  amount: number;
  method: string | null;
  method_detail: string | null;
  note: string | null;
  occurred_at: string;
  reverses: string | null;
}

export async function loadBackupData(db: SupabaseClient, accountId: string): Promise<{ debts: BackupDebt[]; txs: BackupTx[] }> {
  const d = await db.from("debt_balances").select("id, title, currency, due_date, status, balance, contact:contacts(name, phone, email)")
    .eq("account_id", accountId).order("created_at");
  if (d.error) throw new Error(d.error.message);
  const debts = (d.data ?? []) as unknown as BackupDebt[];
  const txs: BackupTx[] = [];
  const ids = debts.map((x) => x.id);
  for (let i = 0; i < ids.length; i += 200) {
    const r = await db.from("transactions").select("debt_id, kind, amount, method, method_detail, note, occurred_at, reverses")
      .in("debt_id", ids.slice(i, i + 200)).order("occurred_at");
    if (r.error) throw new Error(r.error.message);
    txs.push(...((r.data ?? []) as BackupTx[]));
  }
  return { debts, txs };
}

const money = (minor: number) => (minor / 100).toFixed(2);

/**
 * One file that opens in Excel: every customer with what they owe, then every entry of their history.
 * Amounts are plain numbers so they can be added up in Excel.
 */
export function backupCsv(locale: Locale, accountName: string, debts: BackupDebt[], txs: BackupTx[], now = new Date()): string {
  const L = (k: MessageKey) => t(locale, k);
  const byId = new Map(debts.map((d) => [d.id, d]));
  const status = (s: string) => (s === "paid" ? L("debt.paidInFull") : s === "open" ? L("filter.open") : s);
  const type = (x: BackupTx) => (x.reverses ? L("tx.typeUndo") : x.kind === "payment" ? L("tx.typePayment") : L("tx.typeAdded"));
  const signed = (x: BackupTx) => (x.kind === "payment" ? -x.amount : x.amount);
  const rows: (string | number)[][] = [
    [`Dyonee · ${accountName}`, now.toISOString().slice(0, 16).replace("T", " ")],
    [],
    [L("col.customer"), L("debt.phone"), L("debt.email"), L("debt.note"), L("col.currency"), L("col.balance"), L("col.due"), L("col.status")],
    ...debts.map((d) => [d.contact?.name ?? "", d.contact?.phone ?? "", d.contact?.email ?? "", d.title, d.currency, money(d.balance), d.due_date ?? "", status(d.status)]),
    [],
    [L("col.date"), L("col.customer"), L("debt.note"), L("col.type"), L("col.amount"), L("col.currency"), L("col.method"), L("col.note")],
    ...txs.map((x) => {
      const d = byId.get(x.debt_id);
      return [x.occurred_at.slice(0, 16).replace("T", " "), d?.contact?.name ?? "", d?.title ?? "", type(x), money(signed(x)), d?.currency ?? "",
        x.kind === "payment" ? (x.method === "other" && x.method_detail ? x.method_detail : x.method ? t(locale, `method.${x.method}` as MessageKey) : "") : "", x.note ?? ""];
    }),
  ];
  const [head, ...rest] = rows;
  return rowsToCsv(head as string[], rest);
}

export function backupFileName(accountName: string, now = new Date()) {
  const safe = accountName.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 40) || "account";
  return `Dyonee backup - ${safe} - ${now.toISOString().slice(0, 10)}.csv`;
}

// --- Automatic email backups

export type BackupFrequency = "off" | "daily" | "weekly" | "monthly";
/** Hours offered for the automatic backup, in the person's own time zone. */
export const BACKUP_HOURS = [6, 8, 10, 12, 14, 16, 18, 20, 22];
export function hourLabel(locale: string, hour: number) {
  const d = new Date(2026, 0, 1, hour, 0);
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(d);
}
export const BACKUP_FREQUENCIES: BackupFrequency[] = ["off", "daily", "weekly", "monthly"];

export interface BackupSettings { frequency: BackupFrequency; email: string | null; last_sent_at: string | null; send_hour: number }

export async function getBackupSettings(db: SupabaseClient): Promise<BackupSettings> {
  const r = await db.from("backup_settings").select("frequency, email, last_sent_at, send_hour").maybeSingle();
  if (r.error) throw new Error(r.error.message);
  return (r.data as BackupSettings | null) ?? { frequency: "off", email: null, last_sent_at: null, send_hour: 8 };
}

export async function saveBackupSettings(db: SupabaseClient, frequency: BackupFrequency, email: string, sendHour = 8) {
  const { data } = await db.auth.getUser();
  if (!data.user) throw new Error("not signed in");
  const r = await db.from("backup_settings").upsert({ user_id: data.user.id, frequency, email: email.trim().toLowerCase() || null, send_hour: sendHour,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jerusalem", updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}

/** Email a backup of all my accounts right now. Throws "backup.notReady" while email sending isn't set up. */
export async function emailBackupNow(db: SupabaseClient): Promise<string> {
  const r = await db.functions.invoke("send-backups", { body: { mode: "now" } });
  if (r.error) {
    let code = "";
    try { code = ((await (r.error as { context?: Response }).context?.json()) as { error?: string })?.error ?? ""; } catch { /* not json */ }
    throw new Error(code === "not_configured" ? "backup.notReady" : code || r.error.message);
  }
  return (r.data as { email: string }).email;
}
