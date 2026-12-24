import { latinDigits, latinNumbers } from "./text.ts";
import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode, type Debt, type Locale, type Minor, type Transaction } from "./types.ts";

// Building an Intl formatter is slow (very slow on Android), and a list needs one per row, so each kind is built once.
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, DateFormat>();
interface DateFormat { format(date: Date): string }

/** Arabic with the digits 0-9. What "ar" alone gives differs from phone to phone: ٠١٢ on some, 012 on others. */
const western = (locale: string) => `${locale}-u-nu-latn`;

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${options.currency}|${options.minimumFractionDigits}|${options.currencyDisplay}`;
  let f = numberFormats.get(key);
  if (!f) numberFormats.set(key, (f = new Intl.NumberFormat(western(locale), options)));
  return f;
}

/** A shared date formatter, always with the digits 0-9. Use it instead of `new Intl.DateTimeFormat`. */
export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): DateFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = dateFormats.get(key);
  if (!f) {
    const intl = new Intl.DateTimeFormat(western(locale), options);
    dateFormats.set(key, (f = { format: (date) => latinNumbers(intl.format(date)) }));
  }
  return f;
}

/** Largest amount a single entry can hold: 99,999,999.99. */
export const MAX_AMOUNT: Minor = 9_999_999_999;

/**
 * Turn a typed amount like "12.5" into minor units (1250). Returns null if invalid or too big.
 * Also reads Arabic and Persian digits (١٢٫٥) and a comma used as the decimal sign ("12,5"),
 * which is what Arabic, Hebrew and Russian phone keypads type. "1,240" (comma then 3 digits) stays a thousands sign.
 */
export function toMinor(input: string): Minor | null {
  let clean = latinDigits(input)
    .replace(/\u066B/g, ".")
    .replace(/[\s\u066C\u00A0\u202F']/g, "");
  if (!clean.includes(".") && /^\d+,\d{1,2}$/.test(clean)) clean = clean.replace(",", ".");
  clean = clean.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return minor > MAX_AMOUNT ? null : minor;
}

export function formatMoney(amount: Minor, currency: CurrencyCode, locale: string): string {
  const fractional = amount % 100 !== 0;
  return latinNumbers(numberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: fractional ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount / 100));
}

/** Remaining balance of a debt: charges add, payments subtract, adjustments are signed. */
export function balance(txs: Pick<Transaction, "kind" | "amount">[]): Minor {
  return txs.reduce((sum, t) => {
    if (t.kind === "charge") return sum + t.amount;
    if (t.kind === "payment") return sum - t.amount;
    return sum + t.amount;
  }, 0);
}

export function daysOverdue(debt: Pick<Debt, "dueDate" | "status">, today = new Date()): number {
  if (!debt.dueDate || debt.status !== "open") return 0;
  // Compare calendar days only, so time of day does not matter.
  const [y, m, d] = debt.dueDate.split("-").map(Number);
  const dueDay = Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((todayDay - dueDay) / 86_400_000);
  return Math.max(0, diff);
}

/** Debt-age buckets used on the Insights screen. */
export function ageBucket(days: number): "0-30" | "31-60" | "60+" {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  return "60+";
}

/** Date and time in the person's own time zone, e.g. "14 Dec 2026, 13:29". */
export function formatDateTime(locale: Locale, iso: string): string {
  return dateFormat(locale, {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
}

export interface CurrencyAmount { currency: CurrencyCode; amount: Minor }

/** Add up amounts per currency, in the usual currency order (ILS first). Different currencies are never mixed or converted. */
export function sumByCurrency<T extends { currency: CurrencyCode }>(rows: T[], value: (r: T) => Minor): CurrencyAmount[] {
  const m = new Map<CurrencyCode, Minor>();
  for (const r of rows) m.set(r.currency, (m.get(r.currency) ?? 0) + value(r));
  return CURRENCIES.filter((c) => m.has(c)).map((c) => ({ currency: c, amount: m.get(c)! }));
}

/** Currencies that appear in these rows, ILS first. ILS alone when there are none. */
export function currenciesIn(rows: { currency: CurrencyCode }[]): CurrencyCode[] {
  const used = CURRENCIES.filter((c) => rows.some((r) => r.currency === c));
  return used.length ? used : [DEFAULT_CURRENCY];
}

/** "₪1,200 · $300"; leaves out zero amounts, and shows ₪0 (or the given currency) when everything is zero. */
export function formatTotals(parts: CurrencyAmount[], locale: string, zeroCurrency: CurrencyCode = DEFAULT_CURRENCY): string {
  const nonZero = parts.filter((p) => p.amount !== 0);
  if (nonZero.length === 0) return formatMoney(0, parts[0]?.currency ?? zeroCurrency, locale);
  return nonZero.map((p) => formatMoney(p.amount, p.currency, locale)).join(" · ");
}

/** "₪", "$", "€", "£"; the code itself (like "JOD") when there is no short sign. */
export function currencySymbol(c: CurrencyCode, locale = "en"): string {
  return numberFormat(locale, { style: "currency", currency: c, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? c;
}
