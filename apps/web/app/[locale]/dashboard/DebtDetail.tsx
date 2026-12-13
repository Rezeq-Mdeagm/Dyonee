"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatMoney, getDebt, recordPayment, reminderLinks, t, toMinor,
  type AccountRow, type DebtRow, type Locale, type TxRow,
} from "@dyonee/core";

export function DebtDetail({ db, locale, account, debtId, onChanged, onClose }: {
  db: SupabaseClient; locale: Locale; account: AccountRow; debtId: string; onChanged: () => void; onClose: () => void;
}) {
  const [data, setData] = useState<{ debt: DebtRow; txs: TxRow[] } | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const money = (v: number) => formatMoney(v, account.currency, locale);

  const load = useCallback(async () => {
    try { setData(await getDebt(db, debtId)); } catch (e) { setError((e as Error).message); }
  }, [db, debtId]);
  useEffect(() => { load(); }, [load]);

  async function pay(e: FormEvent) {
    e.preventDefault();
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    setBusy(true);
    setError(null);
    try {
      await recordPayment(db, debtId, minor);
      setAmount("");
      await load();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="card">{error ? <p className="error">{error}</p> : <p className="muted">{t(locale, "common.loading")}</p>}</div>;
  const { debt, txs } = data;
  const charged = txs.filter((x) => x.kind === "charge").reduce((s, x) => s + x.amount, 0);
  const paid = Math.max(0, charged - debt.balance);
  const pct = charged > 0 ? Math.min(100, Math.round((paid / charged) * 100)) : 0;
  const links = account.kind === "shop" && debt.balance > 0
    ? reminderLinks(debt.contact?.phone, t(locale, "reminder.message", { name: debt.contact?.name ?? "", from: account.name, amount: money(debt.balance) }))
    : null;

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ margin: 0 }}>{debt.contact?.name}</h2>
        <button className="btn btn-ghost inline" onClick={onClose} aria-label={t(locale, "common.back")}>✕</button>
      </div>
      {debt.contact?.phone && <div className="muted" dir="ltr" style={{ textAlign: "start" }}>{debt.contact.phone}</div>}
      <p className="kpi-label" style={{ marginBottom: 0 }}>{t(locale, "debt.balance")}</p>
      <div className="kpi-value" style={{ marginTop: 4 }}>{debt.status === "paid" ? t(locale, "debt.paidInFull") : money(debt.balance)}</div>
      <div className="progress" role="img" aria-label={`${pct}%`}><div style={{ width: `${pct}%` }} /></div>
      <div className="muted">{t(locale, "ins.paid")} {money(paid)} / {money(charged)} · {debt.due_date ? t(locale, "debt.dueOn", { date: debt.due_date }) : t(locale, "debt.noDue")}</div>

      {debt.status === "open" && (
        <form onSubmit={pay} style={{ marginTop: 16 }}>
          <label className="field">{t(locale, "debt.paymentAmount")}
            <input required inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn btn-primary" disabled={busy}>{t(locale, "action.recordPayment")}</button>
            <button type="button" className="btn btn-ghost inline" onClick={() => setAmount(String(debt.balance / 100))}>{t(locale, "debt.payFull")}</button>
          </div>
        </form>
      )}

      {links && (
        <div className="actions" style={{ marginTop: 12 }}>
          <a className="btn btn-ghost inline" href={links.whatsapp} target="_blank" rel="noreferrer">{t(locale, "action.sendReminder")} · {t(locale, "reminder.whatsapp")}</a>
          <a className="btn btn-ghost inline" href={links.sms}>{t(locale, "reminder.sms")}</a>
        </div>
      )}

      <h3>{t(locale, "debt.history")}</h3>
      <ul className="history">
        {txs.map((x) => (
          <li key={x.id}>
            <span>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")} <span className="muted">· {x.occurred_at.slice(0, 10)}</span></span>
            <span className={x.kind === "payment" ? "minus" : "plus"}>{x.kind === "payment" ? "−" : "+"}{money(x.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
