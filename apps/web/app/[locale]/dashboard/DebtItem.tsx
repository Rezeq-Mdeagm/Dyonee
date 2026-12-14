"use client";

import { balanceText, daysOverdue, daysUntil, debtState, reminderDaysLeft, t, type DebtRow, type Locale } from "@dyonee/core";
import { IconBell, IconPlus } from "../../components/Icons";
import { Avatar } from "./Avatar";

export function stateLabel(locale: Locale, d: DebtRow) {
  const st = debtState(d);
  const late = daysOverdue({ dueDate: d.due_date, status: d.status });
  if (st === "paid") return { st, label: t(locale, d.balance < 0 ? "debt.hasCredit" : "debt.paidInFull") };
  if (late > 0) return { st, label: t(locale, "home.overdueDays", { count: late }) };
  if (d.due_date) return { st, label: dueLabel(locale, d.due_date, formatDate(locale, d.due_date)) };
  return { st, label: t(locale, "debt.noDue") };
}

/** "Due Dec 18 · 4 days left", or "Due today". */
export function dueLabel(locale: Locale, due: string, shown: string) {
  const left = daysUntil(due);
  if (left <= 0) return t(locale, "debt.dueTodayShort");
  return `${t(locale, "debt.dueOn", { date: shown })} · ${left === 1 ? t(locale, "debt.dayLeft") : t(locale, "debt.daysLeft", { count: left })}`;
}

export function formatDate(locale: Locale, iso: string) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(new Date(iso.slice(0, 10) + "T12:00:00"));
}

/** One debt in a list: avatar, name, note, state chip and balance. The whole row is a button. */
export function DebtItem({ d, locale, onOpen, onQuick }: { d: DebtRow; locale: Locale; onOpen: () => void; onQuick?: (kind: "add" | "pay") => void }) {
  const { st, label } = stateLabel(locale, d);
  const name = d.contact?.name ?? "?";
  const remind = reminderDaysLeft(d);
  const closed = st === "paid" && d.balance >= 0; // customers with credit stay bright
  const row = (
    <button className={`row-btn ${closed ? "is-closed" : st === "overdue" ? "is-open is-late" : "is-open"}`} onClick={onOpen}>
      <Avatar name={name} photo={d.contact?.photo_path} style={st === "overdue" ? { background: "var(--overdue-bg)", color: "var(--overdue)" } : undefined} />
      <span className="row-main">
        <span className="row-name" style={{ display: "block" }}>{name}</span>
        <span className="muted" style={{ fontSize: 13 }}><span className={`chip ${st}`}>{label}</span>{remind != null && <span title={remind === 0 ? t(locale, "debt.remindToday") : t(locale, "debt.remindSoon", { days: remind })} style={{ color: "var(--soon)", marginInlineStart: 6, verticalAlign: "middle" }}><IconBell size={14} /></span>}{d.title ? ` · ${d.title}` : ""}</span>
      </span>
      <span className={`row-amount num${d.balance < 0 ? " credit" : d.balance === 0 ? " zero" : ""}`}>{balanceText(locale, d.balance, d.currency)}</span>
    </button>
  );
  if (!onQuick) return row;
  // Quick buttons beside the row: add to this debt, or record a payment, without opening it.
  return (
    <div className={`row-wrap${closed ? " is-closed" : ""}`}>
      {row}
      <div className="row-quick">
        <button type="button" className="quick-btn" onClick={() => onQuick("add")} aria-label={`${t(locale, "quick.addDebt")} · ${name}`} title={t(locale, "quick.addDebt")}><IconPlus size={18} /></button>
        {d.status !== "cancelled" && <button type="button" className="quick-btn pay" onClick={() => onQuick("pay")} aria-label={`${t(locale, "quick.payment")} · ${name}`} title={t(locale, "quick.payment")}>−</button>}
      </div>
    </div>
  );
}
