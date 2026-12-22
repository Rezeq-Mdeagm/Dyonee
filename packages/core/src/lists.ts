import { daysOverdue, formatMoney } from "./money.ts";
import { t } from "./i18n/index.ts";
import type { CurrencyCode, Locale, Minor } from "./types.ts";

export type DebtFilter = "all" | "overdue" | "soon" | "open" | "paid";
export type DebtSort = "due" | "amount" | "name" | "recent";

interface Listable {
  balance: Minor;
  due_date: string | null;
  status: string;
  title: string;
  created_at: string;
  contact: { name: string; phone: string | null } | null;
}

export function debtState(d: Pick<Listable, "due_date" | "status">, today = new Date()): "paid" | "overdue" | "soon" | "ok" {
  if (d.status === "paid") return "paid";
  if (daysOverdue({ dueDate: d.due_date, status: d.status as "open" }, today) > 0) return "overdue";
  if (d.due_date) {
    const days = (Date.parse(d.due_date) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000;
    if (days <= 3) return "soon";
  }
  return "ok";
}

const names = new Intl.Collator();

/** Which of the 6 avatar colors a name gets. The same name always gets the same one. */
export function avatarTone(name: string): number {
  let h = 0;
  for (const ch of name.trim()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h % 6;
}

/** Search by name, phone or note; filter by state; sort. Used by web and mobile lists. */
export function filterDebts<T extends Listable>(rows: T[], query: string, filter: DebtFilter, sort: DebtSort, today = new Date()): T[] {
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const out = rows.filter((d) => {
    const st = debtState(d, today);
    if (filter === "paid" && st !== "paid") return false;
    if (filter === "open" && st === "paid") return false;
    if (filter === "overdue" && st !== "overdue") return false;
    if (filter === "soon" && st !== "soon") return false;
    if (!q) return true;
    const name = (d.contact?.name ?? "").toLowerCase();
    const phone = (d.contact?.phone ?? "").replace(/\D/g, "");
    return name.includes(q) || d.title.toLowerCase().includes(q) || (digits.length >= 3 && phone.includes(digits));
  });
  const byName = (a: T, b: T) => names.compare(a.contact?.name ?? "", b.contact?.name ?? "");
  out.sort((a, b) => {
    if (sort === "amount") return b.balance - a.balance;
    if (sort === "name") return byName(a, b);
    if (sort === "recent") return b.created_at < a.created_at ? -1 : b.created_at > a.created_at ? 1 : 0;
    // due: earliest first, no date last, paid at the end
    if ((a.status === "paid") !== (b.status === "paid")) return a.status === "paid" ? 1 : -1;
    return (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
  });
  return out;
}

/** CSV for Excel. Starts with a BOM so Arabic and Hebrew open correctly. */
export function debtsToCsv(rows: (Listable & { currency?: CurrencyCode })[], headers: [string, string, string, string, string, string, string]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const d of rows) {
    lines.push([d.contact?.name ?? "", d.contact?.phone ?? "", d.title, (d.balance / 100).toFixed(2), d.currency ?? "ILS", d.due_date ?? "", d.status].map(csvCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}

/** One CSV cell. Text that Excel would run as a formula (=, +, @, or - not followed by a digit) gets a leading ' so it shows as text. */
function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^([=+@\t\r]|-(?![\d.]))/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Quick amount buttons (in minor units) for forms. */
export const QUICK_AMOUNTS: Minor[] = [2000, 5000, 10000, 20000, 50000];

/** Choices for the "Due soon" window on the home screen. */
export const DUE_SOON_OPTIONS = [3, 7, 14, 30] as const;

/** Open debts that are late, or due within the next `days` days: late ones first, then by due date. */
export function dueWithin<T extends Pick<Listable, "due_date" | "status"> & { balance: number }>(rows: T[], days: number, today = new Date()): T[] {
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return rows
    .filter((d) => d.status === "open" && d.balance > 0 && d.due_date && (Date.parse(d.due_date) - now) / 86_400_000 <= days)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!));
}

/** Any table as a CSV file that Excel opens correctly (UTF-8 with BOM, so Arabic and Hebrew show right). */
export function rowsToCsv(headers: string[], rows: (string | number)[][]): string {
  return "\uFEFF" + [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/** "₪120" for what is owed, or "Credit ₪50" when the customer paid more than they owed. */
export function balanceText(locale: Locale, balance: number, currency: CurrencyCode): string {
  return balance < 0 ? t(locale, "debt.credit", { amount: formatMoney(-balance, currency, locale) }) : formatMoney(balance, currency, locale);
}
