"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PAYMENT_METHODS, addCharge, balanceText, currencySymbol, findsDebt, formatMoney, localIsoDate, momentOf, onceKey, recordPayment, saveErrorText, t, toMinor, type PaymentMethod, latinNumbers,
} from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconCheck, IconClose, IconSearch } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";
import { ConfirmDialog } from "./ConfirmDialog";
import { Avatar } from "./Avatar";
import { WhenField } from "./WhenField";

export type QuickKind = "add" | "pay";

/** Add to a debt or record a payment for any customer, without opening the customer first. */
export function QuickEntry({ db, locale, debts, reload, toast, onClose, initialDebtId, initialKind }: AppCtx & {
  db: SupabaseClient; onClose: () => void; initialDebtId?: string; initialKind?: QuickKind;
}) {
  const [q, setQ] = useState("");
  const [debtId, setDebtId] = useState<string | null>(initialDebtId ?? null);
  const [kind, setKind] = useState<QuickKind>(initialKind ?? "pay");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(localIsoDate());
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [methodDetail, setMethodDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overpay, setOverpay] = useState<number | null>(null);
  const once = useRef(onceKey()).current;

  const list = useMemo(() => debts
    .filter((d) => d.status !== "cancelled" && (!q.trim() || findsDebt(d, q)))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 8), [debts, q]);
  const debt = debts.find((d) => d.id === debtId) ?? null;
  const money = (v: number) => formatMoney(v, debt?.currency ?? "ILS", locale);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!debt) return;
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    // A payment on a paid or credit customer adds to their credit on purpose; only turning a debt into credit is asked about.
    if (kind === "pay" && debt.balance > 0 && minor > debt.balance) return setOverpay(minor);
    save(minor);
  }

  async function save(minor: number) {
    if (!debt) return;
    setBusy(true); setError(null);
    try {
      const info = { key: once.for(kind, debt.id, minor, method, methodDetail, note, day), at: momentOf(day) };
      if (kind === "pay") await recordPayment(db, debt.id, minor, method, note.trim() || undefined, methodDetail.trim() || undefined, info);
      else await addCharge(db, debt.id, minor, note.trim() || undefined, info);
      await reload();
      toast(t(locale, "quick.done", { name: debt.contact?.name ?? "" }));
      onClose();
    } catch (err) { setError(saveErrorText(locale, err)); setBusy(false); }
  }

  return (
    <Overlay onClose={onClose} locked={busy} keepOnPress={!!(amount || note)}>
      <form className="dialog" style={{ textAlign: "start", width: "min(520px, 100%)", maxHeight: "92vh", overflowY: "auto" }}
        role="dialog" aria-modal="true" aria-labelledby="quick-title" tabIndex={-1} onSubmit={submit}>
        <div className="drawer-head">
          <h2 id="quick-title">{t(locale, "quick.title")}</h2>
          <button type="button" className="icon-btn" disabled={busy} onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>

        {debts.length === 0 ? <p className="muted">{t(locale, "quick.none")}</p> : (
          <>
            <div className="field" role="group" aria-label={t(locale, "quick.customer")}>
              {t(locale, "quick.customer")}
              {debt ? (
                <button type="button" className="row-btn picked" onClick={() => setDebtId(null)}>
                  <Avatar name={debt.contact?.name ?? "?"} photo={debt.contact?.photo_path} />
                  <span className="row-main"><span className="row-name" dir="auto">{debt.contact?.name}</span>
                    <span className="muted" style={{ fontSize: 13 }}>{debt.title}</span></span>
                  <span className="row-amount num">{balanceText(locale, debt.balance, debt.currency)}</span>
                </button>
              ) : (
                <>
                  <span className="search-box">
                    <IconSearch size={18} />
                    <input type="search" autoFocus placeholder={t(locale, "quick.pick")} aria-label={t(locale, "quick.pick")} value={q} onChange={(e) => setQ(e.target.value)} />
                  </span>
                  {list.length === 0 ? <p className="muted">{t(locale, "list.noResults")}</p> : (
                    <div className="list panel" style={{ marginTop: 8 }}>
                      {list.map((d) => (
                        <button type="button" key={d.id} className="row-btn" onClick={() => { setDebtId(d.id); setError(null); }}>
                          <Avatar name={d.contact?.name ?? "?"} photo={d.contact?.photo_path} />
                          <span className="row-main"><span className="row-name" dir="auto">{d.contact?.name}</span>
                            <span className="muted" style={{ fontSize: 13 }}>{d.title || (d.contact?.phone && <bdi dir="ltr">{d.contact.phone}</bdi>)}</span></span>
                          <span className="row-amount num">{balanceText(locale, d.balance, d.currency)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {debt && (
              <>
                <div className="tabs" role="tablist" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginTop: 0 }}>
                  <button type="button" role="tab" aria-selected={kind === "add"} onClick={() => setKind("add")}>{t(locale, "quick.addDebt")}</button>
                  <button type="button" role="tab" aria-selected={kind === "pay"} onClick={() => setKind("pay")}>{t(locale, "quick.payment")}</button>
                </div>
                <label className="field">{t(locale, kind === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount", { cur: currencySymbol(debt.currency) })}
                  <input required autoFocus inputMode="decimal" dir="ltr" value={amount} maxLength={20} onChange={(e) => setAmount(latinNumbers(e.target.value))} style={{ fontSize: 22, fontWeight: 700 }} />
                </label>
                {kind === "pay" && debt.balance > 0 && (
                  <div className="chips" style={{ marginBottom: 14 }}>
                    <button type="button" className="chip-btn" onClick={() => setAmount(String(debt.balance / 100))}>{t(locale, "debt.payFull")} · {money(debt.balance)}</button>
                  </div>
                )}
                <label className="field">{t(locale, "tx.note")}
                  <input dir="auto" value={note} maxLength={200} placeholder={t(locale, "tx.notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
                </label>
                {kind === "pay" && (
                  <div className="field" role="group" aria-label={t(locale, "debt.method")}>
                    {t(locale, "debt.method")}
                    <div className="chips">
                      {PAYMENT_METHODS.map((m) => <button type="button" key={m} className="chip-btn" aria-pressed={method === m} onClick={() => setMethod(m)}>{t(locale, `method.${m}`)}</button>)}
                    </div>
                  </div>
                )}
                {kind === "pay" && method === "other" && (
                  <label className="field">{t(locale, "method.otherDetail")}
                    <input dir="auto" value={methodDetail} maxLength={60} onChange={(e) => setMethodDetail(e.target.value)} />
                  </label>
                )}
                <WhenField locale={locale} value={day} onChange={setDay} />
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn btn-primary btn-block" disabled={busy}>{t(locale, kind === "pay" ? "action.recordPayment" : "debt.addMore")}</button>
              </>
            )}
          </>
        )}
      </form>
      {overpay != null && debt && (
        <ConfirmDialog locale={locale} tone="primary" icon={<IconCheck />}
          title={t(locale, "pay.overTitle", { name: debt.contact?.name ?? "" })}
          body={t(locale, "pay.overBody", { name: debt.contact?.name ?? "", balance: money(debt.balance), amount: money(overpay), extra: money(overpay - debt.balance) })}
          confirmLabel={t(locale, "pay.overYes", { extra: money(overpay - debt.balance) })} cancelLabel={t(locale, "pay.overFix")}
          onCancel={() => setOverpay(null)} onConfirm={async () => { const m = overpay; setOverpay(null); await save(m); }} />
      )}
    </Overlay>
  );
}
