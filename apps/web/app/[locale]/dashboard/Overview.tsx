"use client";

import { debtState, formatMoney, monthlySeries, summarize, t } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { DebtItem } from "./DebtItem";
import { IconPlus } from "../../components/Icons";

export function Overview({ locale, account, debts, txs, openDebt, openAdd, openQuick, go }: AppCtx) {
  const money = (v: number) => formatMoney(v, account.currency, locale);
  const sum = summarize(debts);
  const shop = account.kind === "shop";
  const thisMonth = monthlySeries(txs, 1)[0]!;
  const open = debts.filter((d) => d.status === "open");
  const attention = open
    .filter((d) => ["overdue", "soon"].includes(debtState(d)))
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""))
    .slice(0, 5);

  if (debts.length === 0) {
    return (
      <div className="card empty">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 7h16l-1.5 12.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5z" /><path d="M7 7a5 5 0 0 1 10 0" /></svg>
        <h2>{t(locale, "debt.empty")}</h2>
        <p className="muted">{t(locale, shop ? "onb.shopDesc" : "onb.personalDesc")}</p>
        <button className="btn btn-primary" onClick={openAdd}><IconPlus /> {t(locale, "action.addDebt")}</button>
      </div>
    );
  }

  return (
    <>
      <div className="kpis">
        <div className="card hero">
          <div className="kpi-label">{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</div>
          <div className="kpi-value num">{money(sum.total)}</div>
          <div className="muted">{t(locale, "list.count", { count: sum.open })}</div>
        </div>
        <button className="card" style={{ border: 0, textAlign: "start", cursor: "pointer" }} onClick={() => go("debts")}>
          <div className="kpi-label">{t(locale, "home.overdue")}</div>
          <div className="kpi-value num" style={{ color: "var(--overdue)" }}>{money(sum.overdue)}</div>
          <div className="muted">{t(locale, "list.count", { count: sum.overdueCount })}</div>
        </button>
        <div className="card">
          <div className="kpi-label">{t(locale, shop ? "dash.collectedThisMonth" : "ins.paid")}</div>
          <div className="kpi-value num" style={{ color: "var(--paid)" }}>{money(thisMonth.collected)}</div>
          <div className="muted">{t(locale, "ins.added")}: {money(thisMonth.added)}</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="page-head" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 18 }}>{t(locale, "home.dueSoon")}</h2>
            <button className="btn btn-sm btn-soft" onClick={() => go("debts")}>{t(locale, "home.seeAll")}</button>
          </div>
          {attention.length === 0 ? <p className="muted">{t(locale, "ins.allGood")}</p> : (
            <div className="list">{attention.map((d) => <DebtItem key={d.id} d={d} locale={locale} onOpen={() => openDebt(d.id)} onQuick={(k) => openQuick(d.id, k)} />)}</div>
          )}
        </section>
        <section className="card">
          <div className="page-head" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 18 }}>{t(locale, "sort.recent")}</h2>
          </div>
          <div className="list">
            {[...debts].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5).map((d) => (
              <DebtItem key={d.id} d={d} locale={locale} onOpen={() => openDebt(d.id)} onQuick={(k) => openQuick(d.id, k)} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
