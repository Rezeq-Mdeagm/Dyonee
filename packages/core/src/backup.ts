import type { SupabaseClient } from "@supabase/supabase-js";
import { t, type MessageKey } from "./i18n/index.ts";
import { fetchAll, localIsoDate } from "./api.ts";
import { phoneCell, rowsToCsv, statusText } from "./lists.ts";
import type { CurrencyCode, Locale } from "./types.ts";

/** The smallest shape a backup needs. */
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
  const [debts, txs] = await Promise.all([
    fetchAll<BackupDebt>((from, to) => db.from("debt_balances").select("id, title, currency, due_date, status, balance, contact:contacts(name, phone, email)")
      .eq("account_id", accountId).order("created_at").order("id").range(from, to)),
    fetchAll<BackupTx>((from, to) => db.from("transactions").select("debt_id, kind, amount, method, method_detail, note, occurred_at, reverses, debt:debts!inner(account_id)")
      .eq("debt.account_id", accountId).order("occurred_at").order("id").range(from, to)),
  ]);
  return { debts, txs };
}

const money = (minor: number) => (minor / 100).toFixed(2);
/** "2026-12-22 18:05" in the person's own time zone: Excel reads it as a date in every language. */
const localDateTime = (d: Date) => `${localIsoDate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * One file that opens in Excel: every customer with what they owe, then every entry of their history.
 * Amounts are plain numbers so they can be added up in Excel.
 */
export function backupCsv(locale: Locale, accountName: string, debts: BackupDebt[], txs: BackupTx[], now = new Date()): string {
  const L = (k: MessageKey) => t(locale, k);
  const byId = new Map(debts.map((d) => [d.id, d]));
  const type = (x: BackupTx) => (x.reverses ? L("tx.typeUndo") : x.kind === "payment" ? L("tx.typePayment") : L("tx.typeAdded"));
  const signed = (x: BackupTx) => (x.kind === "payment" ? -x.amount : x.amount);
  const rows: (string | number)[][] = [
    [`Dyonee · ${accountName}`, localDateTime(now)],
    [],
    [L("col.customer"), L("col.phone"), L("col.email"), L("col.for"), L("col.currency"), L("col.balance"), L("col.due"), L("col.status")],
    ...debts.map((d) => [d.contact?.name ?? "", phoneCell(d.contact?.phone), d.contact?.email ?? "", d.title, d.currency, money(d.balance), d.due_date ?? "", statusText(locale, d.status)]),
    [],
    [L("col.date"), L("col.customer"), L("col.for"), L("col.type"), L("col.amount"), L("col.currency"), L("col.method"), L("col.note")],
    ...txs.map((x) => {
      const d = byId.get(x.debt_id);
      return [localDateTime(new Date(x.occurred_at)), d?.contact?.name ?? "", d?.title ?? "", type(x), money(signed(x)), d?.currency ?? "",
        x.kind === "payment" ? (x.method === "other" && x.method_detail ? x.method_detail : x.method ? t(locale, `method.${x.method}` as MessageKey) : "") : "", x.note ?? ""];
    }),
  ];
  const [head, ...rest] = rows;
  return rowsToCsv(head as string[], rest);
}

export function backupFileName(accountName: string, now = new Date()) {
  const safe = accountName.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 40) || "account";
  return `Dyonee backup - ${safe} - ${localIsoDate(now)}.csv`;
}
