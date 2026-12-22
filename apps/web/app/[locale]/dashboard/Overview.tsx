"use client";

import { useState } from "react";
import { DUE_SOON_OPTIONS, currenciesIn, daysOverdue, dueWithin, monthlySeries, summarize, sumByCurrency, t } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { Totals } from "./Totals";
import { DebtItem } from "./DebtItem";
import { IconBolt, IconPlus } from "../../components/Icons";

export function Overview({ locale, account, debts, txs, openDebt, openAdd, openQuick, go, canEdit, reminded }: AppCtx) {
  const sum = summarize(debts);
  const shop = account.kind === "shop";
  const open = debts.filter((d) => d.status === "open");
  const late = open.filter((d) => d.balance > 0 && daysOverdue({ dueDate: d.due_date, status: "open" }) > 0);
  // Money in different currencies is never added together: one line per currency.
  const owed = sumByCurrency(open, (d) => d.balance);
  const overdue = sumByCurrency(late, (d) => d.balance);
  // The bar compares late money with the rest, so it only makes sense inside one currency.
  const one = owed.filter((p) => p.amount !== 0).length === 1 ? owed.find((p) => p.amount !== 0)! : null;
  const latePct = one && one.amount > 0 ? Math.min(100, Math.round(((overdue.find((p) => p.currency === one.currency)?.amount ?? 0) / one.amount) * 100)) : null;
  const month = currenciesIn([...debts, ...txs]).map((c) => ({ currency: c, ...monthlySeries(txs.filter((x) => x.currency === c), 1)[0]! }));
  const collected = month.map((m) => ({ currency: m.currency, amount: m.collected }));
  const added = month.map((m) => ({ currency: m.currency, amount: m.added }));

  // How far ahead "Due soon" looks. Always starts at 3 days.
  const [days, setDays] = useState<number>(3);
  const pickDays = (v: number) => setDays(v);
  const due = dueWithin(open, days);

  if (debts.length === 0) {
    return (
      <div className="card empty">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 7h16l-1.5 12.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5z" /><path d="M7 7a5 5 0 0 1 10 0" /></svg>
        <h2>{t(locale, "debt.empty")}</h2>
        <p className="muted">{t(locale, shop ? "onb.shopDesc" : "onb.personalDesc")}</p>
        {canEdit && <button className="btn btn-primary" onClick={openAdd}><IconPlus /> {t(locale, shop ? "action.addCustomer" : "action.addDebt")}</button>}
        {/* A shop moving from a notebook or Excel can bring everyone at once. The import is in Settings. */}
        {canEdit && shop && <p style={{ margin: "10px 0 0" }}><button type="button" className="btn btn-ghost" onClick={() => go("settings")}>{t(locale, "imp.open")}</button></p>}
      </div>
    );
  }

  return (
    <>
      <section className="money">
        <div className="money-main">
          <div className="money-label">{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</div>
          <Totals className="money-value" parts={owed} locale={locale} />
          {latePct !== null && (
            <div className="money-bar" role="img" aria-label={`${t(locale, "home.overdue")} ${latePct}%`}>
              {latePct > 0 && <span className="late" style={{ flexGrow: latePct }} />}
              {latePct < 100 && <span className="fine" style={{ flexGrow: 100 - latePct }} />}
            </div>
          )}
          <div className="money-note">{t(locale, "list.count", { count: sum.open })}{latePct !== null && latePct > 0 ? ` · ${t(locale, "ins.lateShare", { pct: latePct })}` : ""}</div>
        </div>
        <div className="money-side">
          <button className="money-stat" onClick={() => go("debts")}>
            <span className="money-label">{t(locale, "home.overdue")}</span>
            <Totals className="money-sub late" parts={overdue} locale={locale} />
            <span className="money-note">{t(locale, "list.count", { count: sum.overdueCount })}</span>
          </button>
          <div className="money-stat">
            <span className="money-label">{t(locale, shop ? "dash.collectedThisMonth" : "ins.paid")}</span>
            <Totals className="money-sub good" parts={collected} locale={locale} />
            <span className="money-note money-added">{t(locale, "ins.added")}: <Totals parts={added} locale={locale} /></span>
          </div>
        </div>
      </section>
      {canEdit && <button className="btn btn-soft btn-block btn-lg phone-only" style={{ marginBottom: 16 }} onClick={() => openQuick()}><IconBolt size={20} /> {t(locale, "quick.open")}</button>}

      <div className="grid-2">
        <section className="card with-list">
          <div className="page-head tight">
            <h2>{t(locale, "home.dueSoon")}</h2>
            <button className="btn btn-sm btn-soft" onClick={() => go("debts")}>{t(locale, "home.seeAll")}</button>
          </div>
          <div className="seg" role="group" aria-label={t(locale, "home.dueSoon")}>
            {DUE_SOON_OPTIONS.map((n) => (
              <button key={n} type="button" aria-pressed={days === n} onClick={() => pickDays(n)}>{t(locale, "home.days", { count: n })}</button>
            ))}
          </div>
          <p className="muted" style={{ margin: "10px 0 6px" }}>{t(locale, "home.dueSoonHelp", { count: days })}</p>
          {due.length === 0 ? <p className="muted">{t(locale, "ins.allGood")}</p> : (
            <div className="list">{due.slice(0, 8).map((d) => <DebtItem key={d.id} d={d} locale={locale} reminded={reminded[d.id]} onOpen={() => openDebt(d.id)} onQuick={canEdit ? (k) => openQuick(d.id, k) : undefined} />)}</div>
          )}
        </section>
        <section className="card with-list">
          <div className="page-head tight">
            <h2>{t(locale, "sort.recent")}</h2>
          </div>
          <div className="list">
            {[...debts].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5).map((d) => (
              <DebtItem key={d.id} d={d} locale={locale} reminded={reminded[d.id]} onOpen={() => openDebt(d.id)} onQuick={canEdit ? (k) => openQuick(d.id, k) : undefined} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
