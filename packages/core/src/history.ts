import { localIsoDate, methodLabelKey, type HistoryData, type HistoryRow, PAYMENT_METHODS, type PaymentMethod } from "./api.ts";
import { findsDebt, phoneCell, rowsToCsv } from "./lists.ts";
import { dateFormat, formatDateTime, formatMoney, formatTotals, sumByCurrency, toMinor, type CurrencyAmount } from "./money.ts";
import { reminderLinks } from "./reminders.ts";
import { latinDigits, matchesSearch } from "./text.ts";
import { t } from "./i18n/index.ts";
import { CURRENCIES, type CurrencyCode, type Locale } from "./types.ts";

/** One line of the history of all customers. */
export interface HistoryItem extends Omit<HistoryRow, "debt"> {
  contact_id: string;
  name: string;
  phone: string | null;
  photo: string | null;
  /** what the debt is for */
  title: string;
  currency: CurrencyCode;
  /** the day it happened, "2026-12-22", in the person's own time zone */
  day: string;
  /** taken back later; it stays in the list and is left out of every total */
  undone: boolean;
  /** what it did to the debt: more than 0 when the debt grew. `amount` itself is never below 0. */
  change: number;
  /** set on an undo: the kind of entry it took back, and when that one happened (once it has arrived) */
  undoes: { kind: "charge" | "payment"; at: string | null } | null;
}

export function historyItems({ rows, undone }: Pick<HistoryData, "rows" | "undone">): HistoryItem[] {
  const taken = new Set(undone), seen = new Set<string>();
  const when = new Map(rows.map((x) => [x.id, x.occurred_at]));
  const out: HistoryItem[] = [];
  for (const { debt, ...x } of rows) {
    // A new entry between two parts of a long list moves the rest one place on, so one can arrive twice.
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    const change = x.kind === "payment" ? -x.amount : x.amount;
    const undoes = x.reverses ? { kind: change > 0 ? "payment" as const : "charge" as const, at: when.get(x.reverses) ?? null } : null;
    out.push({ ...x, amount: Math.abs(x.amount), change, undoes, contact_id: debt.contact_id, name: debt.contact?.name ?? "?", phone: debt.contact?.phone ? latinDigits(debt.contact.phone) : null, photo: debt.contact?.photo_path ?? null, title: debt.title, currency: debt.currency, day: localIsoDate(new Date(x.occurred_at)), undone: taken.has(x.id) });
  }
  return out;
}

export type HistoryKind = "all" | "charge" | "payment";
export const HISTORY_KINDS: HistoryKind[] = ["all", "charge", "payment"];

export type HistoryPeriod = "all" | "today" | "yesterday" | "week" | "month" | "last" | "year" | "pick";
export const HISTORY_PERIODS: HistoryPeriod[] = ["all", "today", "yesterday", "week", "month", "last", "year", "pick"];

export const PERIOD_LABEL = { all: "hist.allTime", today: "tx.today", yesterday: "tx.yesterday", week: "hist.week", month: "hist.month", last: "hist.lastMonth", year: "hist.year", pick: "hist.pick" } as const;
export const KIND_LABEL = { all: "filter.all", charge: "hist.onlyAdded", payment: "hist.onlyPaid" } as const;

/** "Aug 3, 2026" */
export const shortDay = (locale: Locale, day: string) => { const [y, m, d] = day.split("-").map(Number); return dateFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(y!, m! - 1, d!, 12)); };

/** First and last day, both included. Null means without an end. */
export interface Days { from: string | null; to: string | null }

export function periodDays(period: HistoryPeriod, picked: Days, now = new Date()): Days {
  const day = (y: number, m: number, d: number) => localIsoDate(new Date(y, m, d));
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  if (period === "today") return { from: day(y, m, d), to: null };
  if (period === "yesterday") return { from: day(y, m, d - 1), to: day(y, m, d - 1) };
  if (period === "year") return { from: day(y, 0, 1), to: null };
  if (period === "week") return { from: day(y, m, d - 6), to: null };
  if (period === "month") return { from: day(y, m, 1), to: null };
  if (period === "last") return { from: day(y, m - 1, 1), to: day(y, m, 0) };
  // Two dates the wrong way around mean the days between them all the same.
  if (period === "pick") return picked.from && picked.to && picked.from > picked.to ? { from: picked.to, to: picked.from } : picked;
  return { from: null, to: null };
}

/** The finer filters. An empty text means any. The two amounts are kept the way they were typed. */
export interface HistoryMore { contact: string; method: string; currency: string; by: string; state: "" | "valid" | "undone"; min: string; max: string }
export const NO_MORE: HistoryMore = { contact: "", method: "", currency: "", by: "", state: "", min: "", max: "" };
export const countMore = (more: HistoryMore) => Object.values(more).filter((v) => v.trim()).length;

export interface HistoryFilter { query: string; kind: HistoryKind; days: Days; more?: HistoryMore }

export type HistorySort = "newest" | "oldest" | "largest" | "smallest";
export const HISTORY_SORTS: HistorySort[] = ["newest", "oldest", "largest", "smallest"];

/** Amounts are only compared inside one currency; the currencies follow each other. */
export function sortHistory(items: HistoryItem[], sort: HistorySort): HistoryItem[] {
  if (sort === "newest") return items;
  if (sort === "oldest") return [...items].reverse();
  const way = sort === "largest" ? -1 : 1;
  return [...items].sort((a, b) => CURRENCIES.indexOf(a.currency) - CURRENCIES.indexOf(b.currency) || way * (a.amount - b.amount));
}

/** What there is to choose from in this history: only what really occurs in it. */
export function historyChoices(items: HistoryItem[]) {
  const contacts = new Map<string, { id: string; name: string; phone: string | null }>();
  const methods = new Set<string>(), by = new Set<string>();
  for (const x of items) {
    if (!contacts.has(x.contact_id)) contacts.set(x.contact_id, { id: x.contact_id, name: x.name, phone: x.phone });
    if (x.kind === "payment" && x.method) methods.add(x.method);
    if (x.created_by) by.add(x.created_by);
  }
  const names = new Intl.Collator();
  return {
    contacts: [...contacts.values()].sort((a, b) => names.compare(a.name, b.name)),
    methods: PAYMENT_METHODS.filter((m) => methods.has(m)), by: [...by], currencies: CURRENCIES.filter((c) => items.some((x) => x.currency === c)),
  };
}

/** By customer, by what it was for (any spelling, words in any order), by phone number, or by the exact amount. */
export function filterHistory(items: HistoryItem[], { query, kind, days: { from, to }, more = NO_MORE }: HistoryFilter): HistoryItem[] {
  const q = query.trim(), found = new Map<string, boolean>();
  // "050" is the start of a phone number, not 50.
  const amount = q && !/^0\d/.test(latinDigits(q)) ? toMinor(q) : null;
  const customer = (x: HistoryItem) => {
    let hit = found.get(x.debt_id);
    if (hit === undefined) found.set(x.debt_id, (hit = findsDebt({ title: x.title, contact: { name: x.name, phone: x.phone } }, q)));
    return hit;
  };
  const min = toMinor(more.min), max = toMinor(more.max);
  const fits = (x: HistoryItem) => (!more.contact || x.contact_id === more.contact) && (!more.method || (x.kind === "payment" && x.method === more.method)) && (!more.currency || x.currency === more.currency)
    && (!more.by || x.created_by === more.by) && (!more.state || (x.undone || !!x.undoes) === (more.state === "undone")) && (min === null || x.amount >= min) && (max === null || x.amount <= max);
  // An undo is listed with the kind of entry it took back.
  return items.filter((x) => fits(x) && (kind === "all" || (x.undoes?.kind ?? x.kind) === kind) && (!from || x.day >= from) && (!to || x.day <= to)
    && (!q || customer(x) || x.amount === amount || (!!x.note && matchesSearch(`${x.name} ${x.title} ${x.note}`, q))));
}

/** Whether everything of these days has arrived, so their totals can be trusted. */
export const historyReaches = ({ rows, complete }: HistoryData, { from }: Days) => complete || (!!from && rows.length > 0 && localIsoDate(new Date(rows[rows.length - 1]!.occurred_at)) < from);

/** What was added and what was paid, one amount per currency. */
export function historyTotals(items: HistoryItem[]): { added: CurrencyAmount[]; paid: CurrencyAmount[] } {
  const sum = (kind: string) => sumByCurrency(items.filter((x) => x.kind === kind && !x.undone), (x) => x.amount);
  return { added: sum("charge"), paid: sum("payment") };
}

/** The entries of each day together, in the order they come. */
export function historyDays(items: HistoryItem[]): { day: string; items: HistoryItem[] }[] {
  const out: { day: string; items: HistoryItem[] }[] = [];
  for (const x of items) {
    const last = out[out.length - 1];
    if (last?.day === x.day) last.items.push(x); else out.push({ day: x.day, items: [x] });
  }
  return out;
}

/** "Today", "Yesterday", "Sunday, December 20", with the year when it isn't this one. */
export function dayTitle(locale: Locale, day: string, now = new Date()): string {
  const [y, m, d] = day.split("-").map(Number);
  if (day === localIsoDate(now)) return t(locale, "tx.today");
  if (day === localIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return t(locale, "tx.yesterday");
  return dateFormat(locale, { weekday: "long", day: "numeric", month: "long", ...(y !== now.getFullYear() ? { year: "numeric" } : {}) }).format(new Date(y!, m! - 1, d!, 12));
}

/** "+₪520" for debt that was added, "−₪100" for a payment: what the entry did to the debt. */
export const signedAmount = (locale: Locale, x: Pick<HistoryItem, "change" | "amount" | "currency">) => `${x.change < 0 ? "−" : "+"}${formatMoney(x.amount, x.currency, locale)}`;

/** Every entry can be taken back once; an undo itself can't. */
export const canUndo = (x: HistoryItem) => !x.undone && !x.undoes;

const methodName = (locale: Locale, x: HistoryItem) => {
  if (x.kind !== "payment" || !x.method) return "";
  const key = methodLabelKey(x.method as PaymentMethod);
  return x.method === "other" && x.method_detail ? x.method_detail : key ? t(locale, key) : x.method;
};
const undoName = (locale: Locale, u: NonNullable<HistoryItem["undoes"]>) => t(locale, u.kind === "payment" ? "tx.undoPayment" : "tx.undoCharge");
const purpose = (x: HistoryItem) => x.note || (x.kind === "charge" ? x.title : "");

/** Written down on a later day than it happened: its hour says nothing then. */
const typedLater = (x: HistoryItem) => (x.recorded_at && localIsoDate(new Date(x.recorded_at)) !== x.day ? x.recorded_at : null);

/** The small print of one entry: what it was, how it was paid, for what, and who wrote it down when there are several people. */
export function historyFacts(locale: Locale, x: HistoryItem, by?: string): string[] {
  const later = typedLater(x);
  if (x.undoes) return [undoName(locale, x.undoes), x.undoes.at ? t(locale, "act.for", { date: formatDateTime(locale, x.undoes.at) }) : "", by ?? ""].filter(Boolean);
  return [
    t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge"), methodName(locale, x), purpose(x), by ?? "",
    later ? t(locale, "tx.typedOn", { date: formatDateTime(locale, later) }) : "",
  ].filter(Boolean);
}

/** The time of day, or nothing for an entry that was written down on another day. */
export const historyTime = (locale: Locale, x: HistoryItem) => (typedLater(x) ? "" : dateFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(x.occurred_at)));

/** The list for Excel. The people column is there when more than one person works in the account. */
export function historyToCsv(locale: Locale, items: HistoryItem[], people: Record<string, string>): string {
  const several = Object.keys(people).length > 0;
  return rowsToCsv(
    [t(locale, "col.date"), t(locale, "col.customer"), t(locale, "col.phone"), t(locale, "col.type"), t(locale, "col.amount"), t(locale, "col.currency"), t(locale, "col.method"), t(locale, "col.note"), ...(several ? [t(locale, "col.by")] : []), t(locale, "col.status")],
    items.map((x) => [
      formatDateTime(locale, x.occurred_at), x.name, phoneCell(x.phone), x.undoes ? undoName(locale, x.undoes) : t(locale, x.kind === "payment" ? "tx.typePayment" : "tx.typeAdded"),
      (x.change / 100).toFixed(2), x.currency, methodName(locale, x), purpose(x),
      ...(several ? [(x.created_by && people[x.created_by]) || ""] : []), x.undone ? t(locale, "tx.undone") : "",
    ]),
  );
}

/** The list as a message, one entry on a line. A very long one is cut, which its last line says. */
export function historyToText(locale: Locale, items: HistoryItem[], most = 400): string {
  const lines = items.slice(0, most).map((x) => [formatDateTime(locale, x.occurred_at), x.name, signedAmount(locale, x), x.undoes ? undoName(locale, x.undoes) : "", methodName(locale, x), purpose(x), x.undone ? `(${t(locale, "tx.undone")})` : ""].filter(Boolean).join("  "));
  return [...lines, ...(items.length > most ? [`… ${t(locale, "hist.count", { count: items.length })}`] : [])].join("\n");
}

/** The whole message: a title, the entries, and what was added and paid. An undone entry says so and counts in no total. */
export function historyMessage(locale: Locale, title: string, items: HistoryItem[], most?: number): string {
  const { added, paid } = historyTotals(items), has = (kind: string) => items.some((x) => x.kind === kind);
  return [
    title, historyToText(locale, items, most),
    has("charge") ? `${t(locale, "hist.onlyAdded")}: ${formatTotals(added, locale)}` : "", has("payment") ? `${t(locale, "hist.onlyPaid")}: ${formatTotals(paid, locale)}` : "",
  ].filter(Boolean).join("\n");
}

/** WhatsApp with the message in it: to this phone number, or to whoever is picked there. A link can't hold a very long list, so it gets the first ones. */
export function historyWhatsapp(locale: Locale, title: string, items: HistoryItem[], phone?: string | null): string {
  const message = historyMessage(locale, title, items, 30);
  return reminderLinks(phone, message)?.whatsapp ?? `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** The first line of a message: one customer's statement, or the shop, "History" and the period. */
export function historyTitle(locale: Locale, account: string, period: HistoryPeriod, { from, to }: Days, customer?: string): string {
  const when = period === "pick" ? [from, to].map((d) => (d ? shortDay(locale, d) : "…")).join(" – ") : t(locale, PERIOD_LABEL[period]);
  return `${customer ? t(locale, "statement.header", { name: customer, from: account }) : `${account} · ${t(locale, "nav.history")}`} · ${when}`;
}
