import type { CurrencyCode, Debt, Locale, Minor, Transaction } from "./types.ts";

/** Turn a typed amount like "12.5" into minor units (1250). Returns null if invalid. */
export function toMinor(input: string): Minor | null {
  const clean = input.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export function formatMoney(amount: Minor, currency: CurrencyCode, locale: string): string {
  const fractional = amount % 100 !== 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: fractional ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount / 100);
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
  return new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
}
