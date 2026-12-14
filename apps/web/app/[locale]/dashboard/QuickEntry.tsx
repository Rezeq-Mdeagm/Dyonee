"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText, currencySymbol, PAYMENT_METHODS, addCharge, formatMoney, recordPayment, t, toMinor, type PaymentMethod } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconClose, IconSearch } from "../../components/Icons";
import { ConfirmDialog } from "./ConfirmDialog";
import { Avatar } from "./Avatar";

export type QuickKind = "add" | "pay";
type Kind = QuickKind;

/** Add to a debt or record a payment for any customer, without opening the customer first. */
export function QuickEntry({ db, locale, account, debts, reload, toast, onClose, initialDebtId, initialKind }: AppCtx & {
  db: SupabaseClient; onClose: () => void; initialDebtId?: string; initialKind?: QuickKind;
}) {
  const [q, setQ] = useState("");
  const [debtId, setDebtId] = useState<string | null>(initialDebtId ?? null);
  const [kind, setKind] = useState<Kind>(initialKind ?? "pay");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [methodDetail, setMethodDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overpay, setOverpay] = useState<number | null>(null);
  const money = (v: number, c = debt?.currency) => formatMoney(v, c ?? "ILS", locale);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return debts
      .filter((d) => d.status !== "cancelled")
      .filter((d) => !s || (d.contact?.name ?? "").toLowerCase().includes(s) || (d.contact?.phone ?? "").includes(s) || d.title.toLowerCase().includes(s))
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 8);
  }, [debts, q]);
  const debt = debts.find((d) => d.id === debtId) ?? null;
  const canPay = !!debt; // a payment on a paid or credit customer adds to their credit
  const effectiveKind: Kind = canPay ? kind : "add";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!debt) return;
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    if (effectiveKind === "pay" && debt.balance > 0 && minor > debt.balance) return setOverpay(minor);
    return save(minor);
  }

  async function save(minor: number) {
    if (!debt) return;
    setBusy(true); setError(null);
    try {
      if (effectiveKind === "pay") await recordPayment(db, debt.id, minor, method, note.trim() || undefined, methodDetail.trim() || undefined);
      else await addCharge(db, debt.id, minor, note.trim() || undefined);
      await reload();
      toast(t(locale, "quick.done", { name: debt.contact?.name ?? "" }));
      onClose();
    } catch (err) { setError(errorText(locale, err)); setBusy(false); }
  }

  return (
    <div className="overlay center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="dialog" style={{ textAlign: "start", width: "min(520px, 100%)", maxHeight: "92vh", overflowY: "auto" }}
        role="dialog" aria-modal="true" aria-labelledby="quick-title" onSubmit={submit}>
        <div className="drawer-head">
          <h2 id="quick-title">{t(locale, "quick.title")}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>

        {debts.length === 0 ? <p className="muted">{t(locale, "quick.none")}</p> : (
          <>
            <div className="field" role="group" aria-label={t(locale, "quick.customer")}>
              {t(locale, "quick.customer")}
              {debt ? (
                <button type="button" className="row-btn" onClick={() => setDebtId(null)} style={{ border: "1.5px solid var(--primary)", borderRadius: 14 }}>
                  <Avatar name={debt.contact?.name ?? "?"} photo={debt.contact?.photo_path} />
                  <span className="row-main"><span className="row-name" style={{ display: "block" }}>{debt.contact?.name}</span>
                    <span className="muted" style={{ fontSize: 13 }}>{debt.title}</span></span>
                  <span className="row-amount num">{money(debt.balance)}</span>
                </button>
              ) : (
                <>
                  <span className="search" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <IconSearch size={18} />
                    <input type="search" autoFocus placeholder={t(locale, "quick.pick")} aria-label={t(locale, "quick.pick")} value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
                  </span>
                  <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                    {list.map((d) => (
                      <button type="button" key={d.id} className="row-btn" onClick={() => { setDebtId(d.id); setError(null); }}>
                        <Avatar name={d.contact?.name ?? "?"} photo={d.contact?.photo_path} />
                        <span className="row-main"><span className="row-name" style={{ display: "block" }}>{d.contact?.name}</span>
                          <span className="muted" style={{ fontSize: 13 }}>{d.title}</span></span>
                        <span className="row-amount num">{money(d.balance, d.currency)}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {debt && (
              <>
                <div className="tabs" role="tablist" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginTop: 0 }}>
                  <button type="button" role="tab" aria-selected={effectiveKind === "add"} onClick={() => setKind("add")}>{t(locale, "quick.addDebt")}</button>
                  <button type="button" role="tab" aria-selected={effectiveKind === "pay"} disabled={!canPay} onClick={() => setKind("pay")}>{t(locale, "quick.payment")}</button>
                </div>
                <label className="field">{t(locale, effectiveKind === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount", { cur: currencySymbol(debt.currency) })}
                  <input required autoFocus inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ fontSize: 22, fontWeight: 700 }} />
                </label>
                {effectiveKind === "pay" && debt.balance > 0 && (
                  <div className="chips" style={{ marginBottom: 14 }}>
                    <button type="button" className="chip-btn" onClick={() => setAmount(String(debt.balance / 100))}>{t(locale, "debt.payFull")} · {money(debt.balance)}</button>
                  </div>
                )}
                <label className="field">{t(locale, "tx.note")}
                  <input value={note} maxLength={200} placeholder={t(locale, "tx.notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
                </label>
                {effectiveKind === "pay" && (
                  <div className="field" role="group" aria-label={t(locale, "debt.method")}>
                    {t(locale, "debt.method")}
                    <div className="chips">
                      {PAYMENT_METHODS.map((m) => <button type="button" key={m} className="chip-btn" aria-pressed={method === m} onClick={() => setMethod(m)}>{t(locale, `method.${m}`)}</button>)}
                    </div>
                  </div>
                )}
                {effectiveKind === "pay" && method === "other" && (
                  <label className="field">{t(locale, "method.otherDetail")}
                    <input value={methodDetail} maxLength={60} onChange={(e) => setMethodDetail(e.target.value)} />
                  </label>
                )}
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn btn-primary btn-block" disabled={busy}>{t(locale, effectiveKind === "pay" ? "action.recordPayment" : "debt.addMore")}</button>
              </>
            )}
          </>
        )}
      </form>
      {overpay != null && debt && (
        <ConfirmDialog locale={locale} tone="primary" icon="💰"
          title={t(locale, "pay.overTitle", { name: debt.contact?.name ?? "" })}
          body={t(locale, "pay.overBody", { name: debt.contact?.name ?? "", balance: money(debt.balance), amount: money(overpay), extra: money(overpay - debt.balance) })}
          confirmLabel={t(locale, "pay.overYes", { extra: money(overpay - debt.balance) })} cancelLabel={t(locale, "pay.overFix")}
          onCancel={() => setOverpay(null)} onConfirm={async () => { const m = overpay; setOverpay(null); await save(m); }} />
      )}
    </div>
  );
}
