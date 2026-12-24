import { dateFormat, daysOverdue, formatMoney } from "./money.ts";
import { daysUntil } from "./insights.ts";
import { latinDigits, matchesSearch, sameName } from "./text.ts";
import { t, type MessageKey } from "./i18n/index.ts";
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

export function debtState(d: Pick<Listable, "due_date" | "status"> & { balance?: Minor }, today = new Date()): "paid" | "overdue" | "soon" | "ok" {
  if (d.status === "paid") return "paid";
  // A customer who was added with nothing owed yet can't be late.
  if (d.balance !== undefined && d.balance <= 0) return "ok";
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

/** Whether a search finds this debt by its customer's name, phone or note. Any spelling and any digits; see foldText. */
export function findsDebt(d: Pick<Listable, "title" | "contact">, query: string): boolean {
  if (matchesSearch(`${d.contact?.name ?? ""} ${d.title}`, query)) return true;
  const digits = homeDigits(query);
  return digits.length >= 3 && !/\p{L}/u.test(query) && homeDigits(d.contact?.phone ?? "").includes(digits);
}

/** The digits of a phone number the way it is dialed at home: 050-123, 050 123, +972 50 123 and 00972 50 123 are the same. */
const homeDigits = (phone: string) => latinDigits(phone).replace(/\D/g, "").replace(/^(00)?972(?=\d{2})0?/, "0");

/** A customer we already have, to pick from while typing a name. */
export interface KnownContact { id: string; name: string; phone: string | null; photo: string | null }

/** Every customer once, the most recent first. */
export function knownContacts(debts: { contact_id: string; created_at: string; contact: { name: string; phone: string | null; photo_path?: string | null } | null }[]): KnownContact[] {
  const map = new Map<string, KnownContact>();
  for (const d of [...debts].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (d.contact && !map.has(d.contact_id)) map.set(d.contact_id, { id: d.contact_id, name: d.contact.name, phone: d.contact.phone, photo: d.contact.photo_path ?? null });
  }
  return [...map.values()];
}

/** People with exactly the typed name (there can be several), and a few whose name has it inside. */
export function findContacts(contacts: KnownContact[], typed: string, max = 5): { same: KnownContact[]; similar: KnownContact[] } {
  if (!typed.trim()) return { same: [], similar: [] };
  const same = contacts.filter((c) => sameName(c.name, typed));
  return { same, similar: same.length ? [] : contacts.filter((c) => matchesSearch(c.name, typed)).slice(0, max) };
}

/** Search by name, phone or note; filter by state; sort. Used by web and mobile lists. */
export function filterDebts<T extends Listable>(rows: T[], query: string, filter: DebtFilter, sort: DebtSort, today = new Date()): T[] {
  const q = query.trim();
  const out = rows.filter((d) => {
    const st = debtState(d, today);
    if (filter === "paid" && st !== "paid") return false;
    if (filter === "open" && st === "paid") return false;
    if (filter === "overdue" && st !== "overdue") return false;
    if (filter === "soon" && st !== "soon") return false;
    return !q || findsDebt(d, q);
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

/** "Open", "Paid in full"... in the person's language; the word itself for anything else. */
export function statusText(locale: Locale, status: string): string {
  const key: MessageKey | null = status === "paid" ? "debt.paidInFull" : status === "open" ? "filter.open" : status === "cancelled" ? "admin.status.cancelled" : null;
  return key ? t(locale, key) : status;
}

/** CSV for Excel. Starts with a BOM so Arabic and Hebrew open correctly. With a language, the status is written in it. */
export function debtsToCsv(rows: (Listable & { currency?: CurrencyCode })[], headers: [string, string, string, string, string, string, string], locale?: Locale): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const d of rows) {
    lines.push([d.contact?.name ?? "", phoneCell(d.contact?.phone), d.title, (d.balance / 100).toFixed(2), d.currency ?? "ILS", d.due_date ?? "", locale ? statusText(locale, d.status) : d.status].map(csvCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}

/** One CSV cell. Text that Excel would run as a formula (=, +, @, or - not followed by a digit) gets a leading ' so it shows as text. */
function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^([=+@\t\r]|-(?![\d.]))/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A phone number for Excel. A space inside keeps it a text there, so 0501234567 doesn't lose its 0 and +972... isn't a sum. */
export function phoneCell(phone: string | null | undefined): string {
  const p = latinDigits(phone ?? "").trim();
  return /^\+?\d{7,15}$/.test(p) ? p.replace(/^(\+\d{3}|\d{3})/, "$1 ").replace(/^\+/, "00") : p;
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

/**
 * When a debt is due. In lists it is short, because the row also has a name, a note and an amount:
 * "Due tomorrow", "Due in 5 days", and the date itself from two weeks away. The full one has both.
 */
export function dueText(locale: Locale, due: string, form: "short" | "full", today = new Date()): string {
  const left = daysUntil(due, today);
  if (left <= 0) return t(locale, "debt.dueTodayShort");
  const date = t(locale, "debt.dueOn", { date: dateFormat(locale, { day: "numeric", month: "short" }).format(new Date(due.slice(0, 10) + "T12:00:00")) });
  if (form === "short") return left <= 14 ? t(locale, "ins.dueIn", { count: left }) : date;
  return `${date} · ${t(locale, "debt.daysLeft", { count: left })}`;
}

/** The state of a debt in words, with its color name: paid, credit, late, due soon or no date. */
export function stateText(locale: Locale, d: Pick<Listable, "due_date" | "status" | "balance">, form: "short" | "full" = "short", today = new Date()) {
  const st = debtState(d, today);
  if (st === "paid") return { st, label: t(locale, d.balance < 0 ? "debt.hasCredit" : "debt.paidInFull") };
  if (st === "overdue") return { st, label: t(locale, "home.overdueDays", { count: daysOverdue({ dueDate: d.due_date, status: "open" }, today) }) };
  if (d.balance === 0) return { st, label: t(locale, "debt.nothingOwed") };
  return { st, label: d.due_date ? dueText(locale, d.due_date, form, today) : t(locale, "debt.noDue") };
}
