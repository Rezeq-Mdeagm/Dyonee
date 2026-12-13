"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  daysOverdue, formatMoney, listAccountTransactions, listDebts, summarize, t,
  type AccountRow, type AccountTxRow, type DebtRow, type Locale,
} from "@dyonee/core";
import { AddDebtForm } from "./AddDebtForm";
import { DebtDetail } from "./DebtDetail";
import { Insights } from "./Insights";

export function statusOf(d: Pick<DebtRow, "due_date" | "status">): "overdue" | "soon" | "ok" {
  if (daysOverdue({ dueDate: d.due_date, status: d.status }) > 0) return "overdue";
  if (d.due_date) {
    const days = (new Date(d.due_date).getTime() - Date.now()) / 86_400_000;
    if (days <= 3) return "soon";
  }
  return "ok";
}

export function Debts({ db, locale, account }: { db: SupabaseClient; locale: Locale; account: AccountRow }) {
  const [debts, setDebts] = useState<DebtRow[] | null>(null);
  const [txs, setTxs] = useState<AccountTxRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const money = (v: number) => formatMoney(v, account.currency, locale);
  const shop = account.kind === "shop";

  const load = useCallback(async () => {
    try {
      const since = new Date();
      since.setMonth(since.getMonth() - 6, 1);
      const [d, tx] = await Promise.all([listDebts(db, account.id), listAccountTransactions(db, account.id, since.toISOString())]);
      setDebts(d);
      setTxs(tx);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [db, account.id]);

  useEffect(() => { load(); }, [load]);

  if (error) return <p className="error">{t(locale, "common.error", { message: error })}</p>;
  if (!debts) return <p className="muted">{t(locale, "common.loading")}</p>;
  const sum = summarize(debts);

  return (
    <>
      <div className="app-head">
        <h1>{account.name}</h1>
        <button className="btn btn-primary" onClick={() => { setAdding(true); setSelected(null); }}>+ {t(locale, "action.addDebt")}</button>
      </div>

      <div className="kpis">
        <div className="card dark"><div className="kpi-label">{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</div><div className="kpi-value">{money(sum.total)}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "home.overdue")}</div><div className="kpi-value" style={{ color: "var(--overdue)" }}>{money(sum.overdue)}</div><div className="muted">{sum.overdueCount}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "home.openDebts")}</div><div className="kpi-value">{sum.open}</div></div>
      </div>

      <div className="layout">
        <section className="card main">
          <h2 style={{ marginTop: 0 }}>{t(locale, shop ? "nav.customers" : "nav.debts")}</h2>
          {debts.length === 0 ? (
            <p className="muted">{t(locale, "debt.empty")}</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t(locale, "col.name")}</th>
                    <th scope="col" className="num">{t(locale, "col.balance")}</th>
                    <th scope="col">{t(locale, "col.due")}</th>
                    <th scope="col">{t(locale, "col.status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {debts.map((d) => {
                    const st = statusOf(d);
                    const late = daysOverdue({ dueDate: d.due_date, status: d.status });
                    return (
                      <tr key={d.id} className={`clickable ${selected === d.id ? "selected" : ""}`} onClick={() => { setSelected(d.id); setAdding(false); }}>
                        <th scope="row">
                          <button className="linklike" onClick={() => setSelected(d.id)} style={{ all: "unset", cursor: "pointer" }}>{d.contact?.name}</button>
                          {d.title && <div className="muted" style={{ fontWeight: 400 }}>{d.title}</div>}
                        </th>
                        <td className="num">{money(d.balance)}</td>
                        <td>{d.due_date ?? "—"}</td>
                        <td><span className={`chip ${st}`}>{late > 0 ? t(locale, "home.overdueDays", { count: late }) : t(locale, `status.${st}`)}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {(adding || selected) && (
          <aside className="side">
            {adding ? (
              <AddDebtForm db={db} locale={locale} account={account} onDone={(id) => { setAdding(false); if (id) { setSelected(id); load(); } }} />
            ) : selected ? (
              <DebtDetail key={selected} db={db} locale={locale} account={account} debtId={selected} onChanged={load} onClose={() => setSelected(null)} />
            ) : null}
          </aside>
        )}
      </div>

      <Insights locale={locale} account={account} debts={debts} txs={txs} />
    </>
  );
}
