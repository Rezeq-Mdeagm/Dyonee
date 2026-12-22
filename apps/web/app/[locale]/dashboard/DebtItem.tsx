"use client";

import { dateFormat, balanceText, daysOverdue, daysUntil, debtState, reminderDaysLeft, t, type DebtRow, type Locale } from "@dyonee/core";
import { IconBell, IconMinus, IconPlus } from "../../components/Icons";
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
  return dateFormat(locale, { day: "numeric", month: "short" }).format(new Date(iso.slice(0, 10) + "T12:00:00"));
}

/** One debt in a list: avatar, name, state and balance, with quick buttons to add or record a payment. */
export function DebtItem({ d, locale, onOpen, onQuick }: { d: DebtRow; locale: Locale; onOpen: () => void; onQuick?: (kind: "add" | "pay") => void }) {
  const { st, label } = stateLabel(locale, d);
  const name = d.contact?.name ?? "?";
  const remind = reminderDaysLeft(d);
  const closed = st === "paid" && d.balance >= 0; // customers with credit stay bright
  return (
    <div className={`row-wrap${closed ? " is-closed" : ""}`}>
      <button className="row-btn" onClick={onOpen}>
        <Avatar name={name} photo={d.contact?.photo_path} />
        <span className="row-main">
          <span className="row-name" dir="auto">{name}</span>
          <span className="row-sub">
            <span className={`state ${st}`}>{label}</span>
            {remind != null && <span className="row-bell" title={remind === 0 ? t(locale, "debt.remindToday") : t(locale, "debt.remindSoon", { days: remind })}><IconBell size={13} /></span>}
            {d.title ? <><span aria-hidden="true">·</span><span className="row-note" dir="auto">{d.title}</span></> : null}
          </span>
        </span>
        <span className={`row-amount num${d.balance < 0 ? " credit" : d.balance === 0 ? " zero" : ""}`}>{balanceText(locale, d.balance, d.currency)}</span>
      </button>
      {onQuick && (
        <div className="row-quick">
          <button type="button" className="quick-btn" onClick={() => onQuick("add")} aria-label={`${t(locale, "quick.addDebt")} · ${name}`} title={t(locale, "quick.addDebt")}><IconPlus size={17} /></button>
          {d.status !== "cancelled" && <button type="button" className="quick-btn pay" onClick={() => onQuick("pay")} aria-label={`${t(locale, "quick.payment")} · ${name}`} title={t(locale, "quick.payment")}><IconMinus size={17} /></button>}
        </div>
      )}
    </div>
  );
}
