"use client";

import { balanceText, daysAgo, reminderDaysLeft, stateText, t, type DebtRow, type Locale } from "@dyonee/core";
import { IconBell, IconMinus, IconPlus, IconSend } from "../../components/Icons";
import { Avatar } from "./Avatar";

/** "Reminded yesterday", for a customer who was reminded in the last two weeks. */
export function remindedText(locale: Locale, iso: string | undefined): string | null {
  const ago = iso ? daysAgo(iso) : 99;
  return ago > 14 ? null : ago <= 0 ? t(locale, "remind.today") : t(locale, "remind.ago", { count: ago });
}

/** One debt in a list: avatar, name, state and balance, with quick buttons to add or record a payment. */
export function DebtItem({ d, locale, onOpen, onQuick, reminded }: {
  d: DebtRow; locale: Locale; onOpen: () => void; onQuick?: (kind: "add" | "pay") => void;
  /** when the customer was last reminded */
  reminded?: string;
}) {
  const { st, label } = stateText(locale, d);
  const name = d.contact?.name ?? "?";
  const remind = reminderDaysLeft(d);
  const sent = d.balance > 0 ? remindedText(locale, reminded) : null;
  const closed = st === "paid" && d.balance >= 0; // customers with credit stay bright
  return (
    <div className={`row-wrap${closed ? " is-closed" : ""}`}>
      <button className="row-btn" onClick={onOpen}>
        <Avatar name={name} photo={d.contact?.photo_path} />
        <span className="row-main">
          <span className="row-name" dir="auto">{name}</span>
          <span className="row-sub">
            <span className={`state ${st}`}>{label}</span>
            {remind != null && <span className="row-bell" title={remind === 0 ? t(locale, "debt.remindToday") : t(locale, "debt.remindSoon", { count: remind })}><IconBell size={13} /></span>}
            {sent && <span className="row-bell sent" title={sent}><IconSend size={12} /><span className="sr-only">{sent}</span></span>}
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
