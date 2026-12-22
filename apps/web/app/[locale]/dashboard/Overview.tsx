"use client";

import { useState } from "react";
import { DUE_SOON_OPTIONS, currenciesIn, daysOverdue, dueWithin, monthlySeries, summarize, sumByCurrency, t } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { Totals } from "./Totals";
import { DebtItem } from "./DebtItem";
import { IconPlus } from "../../components/Icons";

export function Overview({ locale, account, debts, txs, openDebt, openAdd, openQuick, go, canEdit }: AppCtx) {
  const sum = summarize(debts);
  const shop = account.kind === "shop";
  const open = debts.filter((d) => d.status === "open");
  const late = open.filter((d) => daysOverdue({ dueDate: d.due_date, status: "open" }) > 0);
  // Money in different currencies is never added together: one line per currency.
  const owed = sumByCurrency(open, (d) => d.balance);
  const overdue = sumByCurrency(late, (d) => d.balance);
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
      <div className="kpis">
        <div className="card">
          <div className="kpi-label">{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</div>
          <Totals className="kpi-value" style={{ color: "var(--debt)" }} parts={owed} locale={locale} />
          <div className="muted">{t(locale, "list.count", { count: sum.open })}</div>
        </div>
        <button className="card" style={{ border: 0, textAlign: "start", cursor: "pointer" }} onClick={() => go("debts")}>
          <div className="kpi-label">{t(locale, "home.overdue")}</div>
          <Totals className="kpi-value" style={{ color: "var(--overdue)" }} parts={overdue} locale={locale} />
          <div className="muted">{t(locale, "list.count", { count: sum.overdueCount })}</div>
        </button>
        <div className="card">
          <div className="kpi-label">{t(locale, shop ? "dash.collectedThisMonth" : "ins.paid")}</div>
          <Totals className="kpi-value" style={{ color: "var(--paid)" }} parts={collected} locale={locale} />
          <div className="muted" style={{ display: "flex", gap: 6 }}>{t(locale, "ins.added")}: <Totals parts={added} locale={locale} /></div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="page-head" style={{ marginBottom: 8 }}>
            <h2 style={{ fontSize: 18 }}>{t(locale, "home.dueSoon")}</h2>
            <button className="btn btn-sm btn-soft" onClick={() => go("debts")}>{t(locale, "home.seeAll")}</button>
          </div>
          <div className="chips" role="group" aria-label={t(locale, "home.dueSoon")} style={{ marginBottom: 6 }}>
            {DUE_SOON_OPTIONS.map((n) => (
              <button key={n} type="button" className="chip-btn" aria-pressed={days === n} onClick={() => pickDays(n)}>{t(locale, "home.days", { count: n })}</button>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 0 }}>{t(locale, "home.dueSoonHelp", { count: days })}</p>
          {due.length === 0 ? <p className="muted">{t(locale, "ins.allGood")}</p> : (
            <div className="list">{due.slice(0, 8).map((d) => <DebtItem key={d.id} d={d} locale={locale} onOpen={() => openDebt(d.id)} onQuick={canEdit ? (k) => openQuick(d.id, k) : undefined} />)}</div>
          )}
        </section>
        <section className="card">
          <div className="page-head" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 18 }}>{t(locale, "sort.recent")}</h2>
          </div>
          <div className="list">
            {[...debts].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5).map((d) => (
              <DebtItem key={d.id} d={d} locale={locale} onOpen={() => openDebt(d.id)} onQuick={canEdit ? (k) => openQuick(d.id, k) : undefined} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
