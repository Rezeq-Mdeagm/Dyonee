"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currencySymbol, debtProgress,
  DEFAULT_CURRENCY, PAYMENT_METHODS, addCharge, balanceText, errorText, removeContactPhoto, setContactPhoto, formatDateTime, deleteContact, deleteDebt, formatMoney, rowsToCsv, getDebt, getStatementLink, withStatementLink, recordPayment, reminderDaysLeft, reminderLinks, t, toMinor, undoTransaction, updateDebt,
  type CurrencyCode, type DebtRow, type PaymentMethod, type TxRow,
} from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { stateLabel, formatDate } from "./DebtItem";
import { IconBell, IconCheck, IconCamera, IconClose, IconDownload, IconSend, IconUndo } from "../../components/Icons";
import { CurrencyPicker } from "./Totals";
import { ConfirmDialog } from "./ConfirmDialog";
import { LiveStatement } from "./LiveStatement";
import { Avatar, squareJpeg } from "./Avatar";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, remindLabel, toSchedule, type Schedule } from "./ScheduleFields";

type Panel = "pay" | "add" | "edit" | null;

export function DebtDrawer({ db, locale, account, debts, debtId, onClose, reload, toast, canEdit }: AppCtx & { db: SupabaseClient; debtId: string; onClose: () => void }) {
  // Open at once with what the list already knows; the history follows a moment later.
  const known = debts.find((d) => d.id === debtId);
  const [data, setData] = useState<{ debt: DebtRow; txs: TxRow[] } | null>(null);
  const shown = data ?? (known ? { debt: known, txs: [] as TxRow[] } : null);
  const [panel, setPanel] = useState<Panel>("add");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [edit, setEdit] = useState({ name: known?.contact?.name ?? "", phone: known?.contact?.phone ?? "", email: known?.contact?.email ?? "", title: known?.title ?? "" });
  const [schedule, setSchedule] = useState<Schedule>(known ? toSchedule(known) : NO_SCHEDULE);
  const [methodDetail, setMethodDetail] = useState("");
  const [undoId, setUndoId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removeCustomer, setRemoveCustomer] = useState(false);
  const [overpay, setOverpay] = useState<number | null>(null);
  /** the customer's live statement link, when they have one */
  const [linkToken, setLinkToken] = useState<string | null>(null);
  /** the payment just saved, to offer a receipt for it */
  const [receipt, setReceipt] = useState<{ amount: number; balance: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>(known?.currency ?? DEFAULT_CURRENCY);
  // Each debt has its own currency; its payments are in that currency too.
  const money = (v: number) => formatMoney(v, shown?.debt.currency ?? DEFAULT_CURRENCY, locale);

  const load = useCallback(async () => {
    try {
      const d = await getDebt(db, debtId);
      setData(d);
      setEdit({ name: d.debt.contact?.name ?? "", phone: d.debt.contact?.phone ?? "", email: d.debt.contact?.email ?? "", title: d.debt.title });
      setSchedule(toSchedule(d.debt));
      setCurrency(d.debt.currency);
    } catch (e) { setError(errorText(locale, e)); }
  }, [db, debtId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const contactId = data?.debt.contact_id;
  const isShop = account.kind === "shop";
  useEffect(() => {
    if (!contactId || !isShop) return;
    let current = true;
    // Without the link everything else still works, so a failure here stays quiet.
    getStatementLink(db, contactId).then((token) => { if (current) setLinkToken(token); }, () => null);
    return () => { current = false; };
  }, [db, contactId, isShop]);

  /** Runs a change and reloads. Returns false (and shows the error) when it failed. */
  async function run(fn: () => Promise<unknown>, msg: string, after: "load" | "none" = "load"): Promise<boolean> {
    setBusy(true);
    setError(null);
    setReceipt(null);
    try { await fn(); toast(msg); setAmount(""); setNote(""); setMethodDetail(""); await Promise.all([after === "load" ? load() : null, reload()]); return true; }
    catch (e) { setError(errorText(locale, e)); return false; }
    finally { setBusy(false); }
  }

  if (!shown) {
    return <div className="overlay"><div className="drawer">{error ? <p className="error">{error}</p> : <p className="muted">{t(locale, "common.loading")}</p>}</div></div>;
  }
  const { debt, txs } = shown;
  const { charged, paid, pct } = debtProgress(txs, debt.balance);
  const name = debt.contact?.name ?? "";
  const { st, label } = stateLabel(locale, debt);
  const reminder = t(locale, "reminder.message", { name, from: account.name, amount: money(debt.balance) });
  const links = account.kind === "shop" && debt.balance > 0 ? reminderLinks(debt.contact?.phone, withStatementLink(locale, reminder, linkToken)) : null;
  const receiptLink = receipt && isShop ? reminderLinks(debt.contact?.phone, withStatementLink(locale, t(locale, receipt.balance > 0 ? "receipt.message" : "receipt.messagePaid", { name, from: account.name, amount: money(receipt.amount), balance: money(receipt.balance) }), linkToken)) : null;

  // An undone entry and its undo cancel out, so the statement leaves both out.
  const undoneIds = new Set(txs.filter((x) => x.reverses).map((x) => x.reverses!));
  const byId = new Map(txs.map((x) => [x.id, x]));
  const remindLeft = reminderDaysLeft(debt);
  const statement = [
    t(locale, "statement.header", { name, from: account.name }),
    ...txs.slice().reverse().filter((x) => !x.reverses && !undoneIds.has(x.id)).map((x) => `${formatDateTime(locale, x.occurred_at)}  ${x.kind === "payment" ? "−" : "+"}${money(x.amount)}${x.note ? `  ${x.note}` : ""}`),
    t(locale, "statement.balance", { amount: money(debt.balance) }),
  ].join("\n");

  // The whole history, oldest first, for Excel or to paste somewhere.
  const methodName = (x: TxRow) => x.kind !== "payment" || !x.method ? "" : x.method === "other" && x.method_detail ? x.method_detail : t(locale, `method.${x.method as PaymentMethod}`);
  const typeName = (x: TxRow) => t(locale, x.reverses ? "tx.typeUndo" : x.kind === "payment" ? "tx.typePayment" : "tx.typeAdded");
  const signed = (x: TxRow) => (x.kind === "payment" ? -x.amount : x.amount);
  const ordered = txs.slice().sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));

  function exportHistory() {
    const csv = rowsToCsv(
      [t(locale, "col.date"), t(locale, "col.type"), t(locale, "col.amount"), t(locale, "col.currency"), t(locale, "col.method"), t(locale, "col.note"), t(locale, "col.status")],
      [
        ...ordered.map((x) => [formatDateTime(locale, x.occurred_at), typeName(x), (signed(x) / 100).toFixed(2), debt.currency, methodName(x), x.note ?? "", undoneIds.has(x.id) ? t(locale, "tx.undone") : ""]),
        [t(locale, "col.balance"), "", (debt.balance / 100).toFixed(2), debt.currency, "", "", ""],
      ],
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const safe = name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "customer";
    Object.assign(document.createElement("a"), { href: url, download: `dyonee-${safe}-${new Date().toISOString().slice(0, 10)}.csv` }).click();
    URL.revokeObjectURL(url);
  }

  async function copyHistory() {
    const text = [
      t(locale, "statement.header", { name, from: account.name }),
      ...ordered.map((x) => [formatDateTime(locale, x.occurred_at), typeName(x), `${signed(x) < 0 ? "−" : "+"}${money(Math.abs(signed(x)))}`, methodName(x), x.note ?? "", undoneIds.has(x.id) ? `(${t(locale, "tx.undone")})` : ""].filter(Boolean).join("  ")),
      t(locale, "statement.balance", { amount: money(debt.balance) }),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    toast(t(locale, "hist.copied"));
  }

  async function share() {
    if (navigator.share) { await navigator.share({ text: statement }).catch(() => null); return; }
    await navigator.clipboard.writeText(statement);
    toast("✓");
  }

  async function pay(minor: number) {
    let left = 0;
    const ok = await run(async () => { left = await recordPayment(db, debt.id, minor, method, note.trim() || undefined, methodDetail.trim() || undefined); }, t(locale, "toast.payment"));
    if (ok) setReceipt({ amount: minor, balance: left });
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    await run(async () => setContactPhoto(db, account.id, debt.contact_id, await squareJpeg(file), "image/jpeg", debt.contact?.photo_path), t(locale, "photo.saved"));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (panel === "edit") {
      if (!edit.name.trim()) return setError(t(locale, "common.nameRequired"));
      return run(() => updateDebt(db, debt.id, { title: edit.title, contactName: edit.name, contactPhone: edit.phone, contactEmail: edit.email, currency, ...fromSchedule(schedule) }), t(locale, "toast.saved"));
    }
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    if (panel === "pay") {
      // Asking only when a payment turns an owing customer into credit; adding to existing credit is on purpose.
      if (debt.balance > 0 && minor > debt.balance) return setOverpay(minor);
      return pay(minor);
    }
    if (panel === "add") return run(() => addCharge(db, debt.id, minor, note.trim() || undefined), t(locale, "toast.saved"));
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="debt-title">
        <div className="drawer-head">
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            {canEdit ? (
              <button type="button" className="photo-btn" onClick={() => fileRef.current?.click()} title={t(locale, debt.contact?.photo_path ? "photo.change" : "photo.add")} aria-label={t(locale, debt.contact?.photo_path ? "photo.change" : "photo.add")}>
                <Avatar name={name} photo={debt.contact?.photo_path} size={56} />
                <span className="photo-badge" aria-hidden="true"><IconCamera size={13} /></span>
              </button>
            ) : <Avatar name={name} photo={debt.contact?.photo_path} size={56} />}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <div style={{ minWidth: 0 }}>
              <h2 id="debt-title" className="row-name" dir="auto">{name}</h2>
              {debt.contact?.phone && <a className="muted" dir="ltr" href={`tel:${debt.contact.phone}`}>{debt.contact.phone}</a>}
              {debt.contact?.email && <><br /><a className="muted" dir="ltr" href={`mailto:${debt.contact.email}`}>{debt.contact.email}</a></>}
              {canEdit && debt.contact?.photo_path && <><br /><button type="button" className="link-btn" onClick={() => run(() => removeContactPhoto(db, debt.contact_id, debt.contact!.photo_path!), t(locale, "toast.saved"))}>{t(locale, "photo.remove")}</button></>}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>

        <div className="money solo">
          <div className="money-label">{t(locale, "debt.balance")}{debt.title ? ` · ${debt.title}` : ""}</div>
          <div className={`money-value num ${debt.balance <= 0 ? "good" : "late"}`}>{debt.balance < 0 ? balanceText(locale, debt.balance, debt.currency) : debt.status === "paid" ? t(locale, "debt.paidInFull") : money(debt.balance)}</div>
          {debt.balance < 0 && <div className="money-note">{t(locale, "debt.creditNote", { name, amount: money(-debt.balance) })}</div>}
          <div className="money-bar" role="img" aria-label={`${data ? pct : 0}%`}><span className="paid" style={{ width: `${data ? pct : 0}%` }} /></div>
          <div className="money-foot">
            <span className="num">{data ? `${t(locale, "ins.paid")} ${money(paid)} / ${money(charged)}` : "\u00a0"}</span>
            <span className={`chip ${st}`}>{label}</span>
          </div>
          {(debt.repeat_day || debt.remind_days != null) && (
            <div className="money-note" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
              {debt.repeat_day ? <span>↻ {t(locale, "debt.repeatEvery", { day: debt.repeat_day })}</span> : null}
              {debt.remind_days != null ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><IconBell size={14} /> {remindLabel(locale, debt.remind_days)}</span> : null}
            </div>
          )}
        </div>

        {remindLeft != null && (
          <p className="notice soon" role="status">
            <IconBell size={18} /> {remindLeft === 0 ? t(locale, "debt.remindToday") : t(locale, "debt.remindSoon", { days: remindLeft })}
          </p>
        )}

        {receiptLink && (
          <div className="notice ok" role="status" style={{ alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1 }}>✓ {t(locale, "toast.payment")}</span>
            <a className="btn btn-sm btn-primary" href={receiptLink.whatsapp} target="_blank" rel="noreferrer" onClick={() => setReceipt(null)}><IconSend size={16} /> {t(locale, "receipt.send")}</a>
          </div>
        )}

        {links && (
          <div className="cta-row" style={{ marginBottom: 12 }}>
            <a className="btn btn-soft" style={{ flex: 1 }} href={links.whatsapp} target="_blank" rel="noreferrer"><IconSend size={18} /> {t(locale, "reminder.whatsapp")}</a>
            <a className="btn btn-ghost" style={{ flex: 1 }} href={links.sms}>{t(locale, "reminder.sms")}</a>
          </div>
        )}

        {canEdit && <div className="tabs" role="tablist" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 0 }}>
          <button role="tab" aria-selected={panel === "add"} onClick={() => setPanel("add")}>{t(locale, "debt.addMore")}</button>
          {debt.status !== "cancelled" && <button role="tab" aria-selected={panel === "pay"} onClick={() => setPanel("pay")}>{t(locale, "action.recordPayment")}</button>}
          <button role="tab" aria-selected={panel === "edit"} onClick={() => setPanel("edit")}>{t(locale, "debt.edit")}</button>
        </div>}

        {canEdit && panel && (
          <form className="section" onSubmit={submit}>
            {panel === "edit" ? (
              <>
                <label className="field">{t(locale, "col.name")}<input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
                <label className="field">{t(locale, "debt.phone")}<input type="tel" dir="ltr" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></label>
                <label className="field">{t(locale, "debt.email")}<input type="email" dir="ltr" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></label>
                <label className="field">{t(locale, "debt.note")}<input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
                <CurrencyPicker label={t(locale, "settings.currency")} value={currency} onChange={setCurrency} />
                <ScheduleFields locale={locale} value={schedule} onChange={setSchedule} />
                <div style={{ height: 14 }} />
              </>
            ) : (
              <>
                <label className="field">{t(locale, panel === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount", { cur: currencySymbol(debt.currency) })}
                  <input required autoFocus inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ fontSize: 22, fontWeight: 700 }} />
                </label>
                {panel === "pay" && debt.balance > 0 && (
                  <>
                    <div className="chips" style={{ marginBottom: 14 }}>
                      <button type="button" className="chip-btn" onClick={() => setAmount(String(debt.balance / 100))}>{t(locale, "debt.payFull")} · {money(debt.balance)}</button>
                      <button type="button" className="chip-btn" onClick={() => setAmount(String(Math.round(debt.balance / 2) / 100))}>½</button>
                    </div>
                  </>
                )}
                <label className="field">{t(locale, "tx.note")}
                  <input value={note} maxLength={200} placeholder={t(locale, "tx.notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
                </label>
                {panel === "pay" && (
                  <div className="field" role="group" aria-label={t(locale, "debt.method")}>
                    {t(locale, "debt.method")}
                    <div className="chips">
                      {PAYMENT_METHODS.map((m) => <button type="button" key={m} className="chip-btn" aria-pressed={method === m} onClick={() => setMethod(m)}>{t(locale, `method.${m}`)}</button>)}
                    </div>
                  </div>
                )}
                {panel === "pay" && method === "other" && (
                  <label className="field">{t(locale, "method.otherDetail")}
                    <input value={methodDetail} maxLength={60} autoFocus onChange={(e) => setMethodDetail(e.target.value)} />
                  </label>
                )}
              </>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy}>{panel === "pay" ? t(locale, "action.recordPayment") : panel === "add" ? t(locale, "debt.addMore") : t(locale, "debt.save")}</button>
          </form>
        )}

        <div className="section">
          <div className="page-head" style={{ marginBottom: 4 }}>
            <h3>{t(locale, "debt.history")}</h3>
            <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button className="btn btn-sm btn-soft" disabled={!data} onClick={share}>{t(locale, "hist.share")}</button>
              <button className="btn btn-sm btn-ghost" disabled={!data} onClick={exportHistory}><IconDownload size={16} /> {t(locale, "hist.export")}</button>
              <button className="btn btn-sm btn-ghost" disabled={!data} onClick={copyHistory}>{t(locale, "hist.copyShort")}</button>
            </span>
          </div>
          {!data && <div aria-hidden="true"><span className="skel" style={{ height: 16, width: "60%", marginTop: 12 }} /><span className="skel" style={{ height: 16, width: "45%", marginBlock: 14 }} /></div>}
          <ul className="history">
            {txs.map((x) => {
              if (x.reverses) {
                const orig = byId.get(x.reverses);
                return (
                  <li key={x.id}>
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "flex-start" }}><IconUndo size={18} />
                      <span>{t(locale, orig?.kind === "payment" ? "tx.undoPayment" : "tx.undoCharge")}
                        <br /><span className="muted">{formatDateTime(locale, x.occurred_at)}{orig ? ` · ${money(orig.amount)} (${formatDateTime(locale, orig.occurred_at)})` : ""}</span></span></span>
                    <span className="num muted">{x.amount > 0 ? "+" : "−"}{money(Math.abs(x.amount))}</span>
                  </li>
                );
              }
              const undone = undoneIds.has(x.id);
              return (
                <li key={x.id} style={{ flexWrap: "wrap" }}>
                  <span className={undone ? "undone" : undefined}>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")}
                    {x.method && x.kind === "payment" && <span className="muted"> · {x.method === "other" && x.method_detail ? x.method_detail : t(locale, `method.${x.method as PaymentMethod}`)}</span>}
                    <br /><span className="muted">{formatDateTime(locale, x.occurred_at)}{x.note ? ` · ${x.note}` : ""}</span></span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                    {undone ? <span className="chip">{t(locale, "tx.undone")}</span>
                      : canEdit && <button type="button" className="undo-btn" onClick={() => setUndoId(undoId === x.id ? null : x.id)} aria-expanded={undoId === x.id}><IconUndo size={14} /> {t(locale, "tx.undo")}</button>}
                    <span className={`num ${x.kind === "payment" ? "minus" : "plus"} ${undone ? "undone" : ""}`}>{x.kind === "payment" ? "−" : "+"}{money(x.amount)}</span>
                  </span>
                  {undoId === x.id && (
                    <div role="alertdialog" aria-label={t(locale, "tx.undo")} style={{ flexBasis: "100%", marginTop: 10, padding: 12, borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--line)" }}>
                      <p style={{ margin: "0 0 10px" }}>{t(locale, "tx.undoConfirm")}</p>
                      <div className="cta-row">
                        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => run(() => undoTransaction(db, x.id), t(locale, "toast.undone")).then(() => setUndoId(null))}><IconUndo size={16} /> {t(locale, "tx.undo")}</button>
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUndoId(null)}>{t(locale, "debt.cancel")}</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {isShop && <LiveStatement db={db} locale={locale} account={account} contactId={debt.contact_id} name={name} phone={debt.contact?.phone}
          token={linkToken} onToken={setLinkToken} canEdit={canEdit} toast={toast} />}

        {!canEdit ? null : !confirmDelete ? (
          <button className="btn btn-danger btn-block" onClick={() => setConfirmDelete(true)}>{t(locale, "debt.delete")}</button>
        ) : (
          <div className="section" role="alertdialog" aria-labelledby="del-q">
            <p id="del-q" style={{ marginTop: 0 }}>{t(locale, "debt.deleteConfirm")}</p>
            <div className="cta-row">
              <button className="btn btn-danger" disabled={busy} onClick={async () => { if (await run(() => deleteDebt(db, debt.id), t(locale, "toast.deleted"), "none")) onClose(); else setConfirmDelete(false); }}>{t(locale, "debt.delete")}</button>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>{t(locale, "debt.cancel")}</button>
            </div>
          </div>
        )}
        {canEdit && <button className="btn btn-ghost btn-block" style={{ marginTop: 8, color: "var(--overdue)" }} onClick={() => setRemoveCustomer(true)}>{t(locale, "cust.remove")}</button>}
        {overpay != null && (
          <ConfirmDialog locale={locale} tone="primary" icon={<IconCheck />}
            title={t(locale, "pay.overTitle", { name })}
            body={t(locale, "pay.overBody", { name, balance: money(debt.balance), amount: money(overpay), extra: money(overpay - debt.balance) })}
            confirmLabel={t(locale, "pay.overYes", { extra: money(overpay - debt.balance) })} cancelLabel={t(locale, "pay.overFix")}
            onCancel={() => setOverpay(null)}
            onConfirm={async () => { const m = overpay; setOverpay(null); await pay(m); }} />
        )}
        {removeCustomer && (
          <ConfirmDialog locale={locale}
            title={t(locale, "cust.removeQ", { name: debt.contact?.name ?? "" })}
            body={t(locale, "cust.removeBody", { name: debt.contact?.name ?? "", count: Math.max(1, debts.filter((x) => x.contact_id === debt.contact_id).length) })}
            confirmLabel={t(locale, "acct.removeYes")} cancelLabel={t(locale, "debt.cancel")}
            onCancel={() => setRemoveCustomer(false)}
            onConfirm={async () => { await deleteContact(db, debt.contact_id); toast(t(locale, "cust.removed")); await reload(); onClose(); }} />
        )}
      </div>
    </div>
  );
}
