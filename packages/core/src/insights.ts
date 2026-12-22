import { daysOverdue } from "./money.ts";
import type { Minor } from "./types.ts";

export interface MonthPoint {
  /** "2026-12" */
  month: string;
  added: Minor;
  collected: Minor;
}

const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/**
 * Last N calendar months (oldest first) of debt added vs payments collected, in the person's own time zone:
 * a payment at one in the morning on the 1st belongs to the new month.
 * An entry that was undone, and its undo, are left out of every month, so no month ever goes below zero.
 */
export function monthlySeries(
  txs: { id?: string; kind: string; amount: Minor; occurred_at: string; reverses?: string | null }[],
  months = 6,
  today = new Date(),
): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) out.push({ month: monthOf(new Date(today.getFullYear(), today.getMonth() - i, 1)), added: 0, collected: 0 });
  const byMonth = new Map(out.map((p) => [p.month, p]));
  const undone = new Set(txs.map((x) => x.reverses).filter(Boolean));
  for (const tx of txs) {
    if (tx.reverses || (tx.id && undone.has(tx.id))) continue;
    const p = byMonth.get(monthOf(new Date(tx.occurred_at)));
    if (!p) continue;
    if (tx.kind === "charge") p.added += tx.amount;
    else if (tx.kind === "payment") p.collected += tx.amount;
    // An undo saved on this phone before undos carried what they undo: positive cancels a payment, negative an added amount.
    else if (tx.kind === "adjustment") { if (tx.amount > 0) p.collected -= tx.amount; else p.added += tx.amount; }
  }
  return out;
}

export interface AgeBuckets {
  current: Minor; // not yet due or no due date
  d1to30: Minor;
  d31to60: Minor;
  d60plus: Minor;
}

/** How much open debt is in each lateness bucket. */
export function ageBuckets(debts: { balance: Minor; due_date: string | null; status: string }[], today = new Date()): AgeBuckets {
  const b: AgeBuckets = { current: 0, d1to30: 0, d31to60: 0, d60plus: 0 };
  for (const d of debts) {
    if (d.status !== "open" || d.balance <= 0) continue;
    const late = daysOverdue({ dueDate: d.due_date, status: "open" }, today);
    if (late === 0) b.current += d.balance;
    else if (late <= 30) b.d1to30 += d.balance;
    else if (late <= 60) b.d31to60 += d.balance;
    else b.d60plus += d.balance;
  }
  return b;
}

/** Biggest balances grouped by contact, and their share of all open debt (0–100). */
export function topContacts(
  debts: { balance: Minor; status: string; contact_id: string; contact: { name: string } | null }[],
  n = 5,
) {
  const byContact = new Map<string, { id: string; name: string; balance: Minor }>();
  let total = 0;
  for (const d of debts) {
    if (d.status !== "open") continue;
    total += d.balance;
    const cur = byContact.get(d.contact_id) ?? { id: d.contact_id, name: d.contact?.name ?? "?", balance: 0 };
    cur.balance += d.balance;
    byContact.set(d.contact_id, cur);
  }
  const top = [...byContact.values()].sort((a, b) => b.balance - a.balance).slice(0, n);
  const topSum = top.reduce((s, c) => s + c.balance, 0);
  return { top, sharePct: total > 0 ? Math.round((topSum / total) * 100) : 0 };
}

/** Whole calendar days from today until a "YYYY-MM-DD" date (negative when it has passed). */
export function daysUntil(dueDate: string, today = new Date()): number {
  const [y, m, d] = dueDate.split("-").map(Number);
  const due = Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86_400_000);
}

export interface InsightDebt {
  id: string;
  name: string;
  balance: Minor;
  /** days late (for late debts) or days left (for debts due soon) */
  days: number;
}

/**
 * Plain-language numbers for the Insights screen: how this month went, how much came back,
 * who to remind first, what is due this week, and how much of the open money is late.
 */
export function insightSummary(
  debts: { id: string; balance: Minor; due_date: string | null; status: string; contact_id: string; contact: { name: string } | null }[],
  txs: { id?: string; kind: string; amount: Minor; occurred_at: string; reverses?: string | null }[],
  today = new Date(),
) {
  const series = monthlySeries(txs, 6, today);
  const thisMonth = series[series.length - 1]!;
  const lastMonth = series[series.length - 2]!;
  const added6 = series.reduce((s, p) => s + p.added, 0);
  const collected6 = series.reduce((s, p) => s + p.collected, 0);
  const paidBackPct = added6 > 0 ? Math.min(100, Math.round((collected6 / added6) * 100)) : null;
  const changePct = lastMonth.collected > 0 ? Math.round(((thisMonth.collected - lastMonth.collected) / lastMonth.collected) * 100) : null;
  const best = series.reduce((b, p) => (p.collected > b.collected ? p : b), series[0]!);

  const open = debts.filter((d) => d.status === "open" && d.balance > 0);
  const total = open.reduce((s, d) => s + d.balance, 0);
  const row = (d: (typeof open)[number], days: number): InsightDebt => ({ id: d.id, name: d.contact?.name ?? "?", balance: d.balance, days });
  const late = open
    .map((d) => row(d, d.due_date ? -daysUntil(d.due_date, today) : 0))
    .filter((d) => d.days > 0)
    .sort((a, b) => b.days - a.days || b.balance - a.balance);
  const soon = open
    .map((d) => row(d, d.due_date ? daysUntil(d.due_date, today) : -1))
    .filter((d) => d.days >= 0 && d.days <= 7)
    .sort((a, b) => a.days - b.days || b.balance - a.balance);
  const lateTotal = late.reduce((s, d) => s + d.balance, 0);

  return {
    series,
    thisMonth,
    lastMonth,
    added6,
    collected6,
    /** share of the money added in the last 6 months that came back, 0–100; null with nothing added */
    paidBackPct,
    /** collected this month compared with last month, in percent; null when last month had nothing */
    changePct,
    /** the month with the most collected, or null when nothing was collected */
    bestMonth: best.collected > 0 ? best : null,
    total,
    customers: new Set(open.map((d) => d.contact_id)).size,
    late,
    soon,
    lateTotal,
    // Any late money shows at least 1%, so a small late amount is never reported as "none late".
    latePct: total > 0 && lateTotal > 0 ? Math.max(1, Math.round((lateTotal / total) * 100)) : 0,
  };
}
