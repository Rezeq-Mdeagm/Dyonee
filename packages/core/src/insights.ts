import { daysOverdue } from "./money.ts";
import type { Minor } from "./types.ts";

export interface MonthPoint {
  /** "2026-12" */
  month: string;
  added: Minor;
  collected: Minor;
}

/** Last N calendar months (oldest first) of debt added vs payments collected. */
export function monthlySeries(
  txs: { kind: string; amount: Minor; occurred_at: string }[],
  months = 6,
  today = new Date(),
): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    out.push({ month: d.toISOString().slice(0, 7), added: 0, collected: 0 });
  }
  const byMonth = new Map(out.map((p) => [p.month, p]));
  for (const tx of txs) {
    const p = byMonth.get(tx.occurred_at.slice(0, 7));
    if (!p) continue;
    if (tx.kind === "charge") p.added += tx.amount;
    else if (tx.kind === "payment") p.collected += tx.amount;
    // An undo: positive cancels a payment, negative cancels an added amount.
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
  const byContact = new Map<string, { name: string; balance: Minor }>();
  let total = 0;
  for (const d of debts) {
    if (d.status !== "open") continue;
    total += d.balance;
    const cur = byContact.get(d.contact_id) ?? { name: d.contact?.name ?? "?", balance: 0 };
    cur.balance += d.balance;
    byContact.set(d.contact_id, cur);
  }
  const top = [...byContact.values()].sort((a, b) => b.balance - a.balance).slice(0, n);
  const topSum = top.reduce((s, c) => s + c.balance, 0);
  return { top, sharePct: total > 0 ? Math.round((topSum / total) * 100) : 0 };
}
