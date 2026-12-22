"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_CURRENCY, PAYMENT_METHODS, accountPeople, addCharge, balanceText, currencySymbol, debtProgress, deleteContact, deleteDebt, errorText, formatDateTime, formatMoney, getDebt, getStatementLink, localIsoDate, momentOf, onceKey,
  recordPayment, remindedText, reminderDaysLeft, reminderLinks, removeContactPhoto, restoreFromTrash, rowsToCsv, saveErrorText, setContactPhoto, stateText, t, toMinor, undoTransaction, updateDebt, withStatementLink,
  type CurrencyCode, type DebtRow, type PaymentMethod, type TxRow,
} from "@dyonee/core";
import { csvName, downloadCsv } from "../../../lib/download";
import type { AppCtx } from "./DashboardApp";
import { IconBell, IconCheck, IconCamera, IconClose, IconDownload, IconSend, IconTrash, IconUndo } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";
import { CurrencyPicker } from "./Totals";
import { ConfirmDialog } from "./ConfirmDialog";
import { LiveStatement } from "./LiveStatement";
import { Avatar, squareJpeg } from "./Avatar";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, remindLabel, toSchedule, type Schedule } from "./ScheduleFields";
import { WhenField } from "./WhenField";

type Panel = "pay" | "add" | "edit";

export function DebtDrawer({ db, locale, account, debts, debtId, onClose, openDebt, reload, toast, canEdit, reminded, remind }: AppCtx & { db: SupabaseClient; debtId: string; onClose: () => void }) {
  // Open at once with what the list already knows; the history follows a moment later.
  const known = debts.find((d) => d.id === debtId);
  const [data, setData] = useState<{ debt: DebtRow; txs: TxRow[] } | null>(null);
  const shown = data ?? (known ? { debt: known, txs: [] as TxRow[] } : null);
  const [panel, setPanel] = useState<Panel>("add");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(localIsoDate());
  const [edit, setEdit] = useState({ name: known?.contact?.name ?? "", phone: known?.contact?.phone ?? "", email: known?.contact?.email ?? "", title: known?.title ?? "" });
  const [schedule, setSchedule] = useState<Schedule>(known ? toSchedule(known) : NO_SCHEDULE);
  const [methodDetail, setMethodDetail] = useState("");
  const [undoId, setUndoId] = useState<string | null>(null);
  const [asking, setAsking] = useState<"debt" | "customer" | null>(null);
  const [overpay, setOverpay] = useState<number | null>(null);
  /** the customer's live statement link, when they have one */
  const [linkToken, setLinkToken] = useState<string | null>(null);
  /** the payment just saved, to offer a receipt for it */
  const [receipt, setReceipt] = useState<{ amount: number; balance: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>(known?.currency ?? DEFAULT_CURRENCY);
  const once = useRef(onceKey()).current;
  // Each debt has its own currency; its payments are in that currency too.
  const money = (v: number) => formatMoney(v, shown?.debt.currency ?? DEFAULT_CURRENCY, locale);

  // Who recorded each entry, when more than one person works in this account.
  const [people, setPeople] = useState<Record<string, string>>({});
  useEffect(() => {
    accountPeople(db, account.id).then((list) => {
      const members = list.filter((p) => p.user_id);
      if (members.length > 1) setPeople(Object.fromEntries(members.map((p) => [p.user_id!, p.is_me ? t(locale, "act.you") : p.email])));
    }, () => null);
  }, [db, account.id, locale]);

  const load = useCallback(async () => {
    try {
      const d = await getDebt(db, debtId);
      setData(d);
      setEdit({ name: d.debt.contact?.name ?? "", phone: d.debt.contact?.phone ?? "", email: d.debt.contact?.email ?? "", title: d.debt.title });
      setSchedule(toSchedule(d.debt));
      setCurrency(d.debt.currency);
    } catch (e) { setError(errorText(locale, e)); }
  }, [db, debtId, locale]);
  useEffect(() => { load(); }, [load]);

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
  async function run(fn: () => Promise<unknown>, msg: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    setReceipt(null);
    try {
      await fn();
      toast(msg); once.done();
      setAmount(""); setNote(""); setMethodDetail(""); setDay(localIsoDate());
      await Promise.all([load(), reload()]);
      return true;
    } catch (e) { setError(panel === "edit" ? errorText(locale, e) : saveErrorText(locale, e)); return false; }
    finally { setBusy(false); }
  }

  if (!shown) {
    return (
      <Overlay place="end" onClose={onClose}>
        <div className="drawer" role="dialog" aria-modal="true" aria-label={t(locale, "common.loading")} tabIndex={-1}>
          <div className="drawer-head"><span /><button className="icon-btn" onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button></div>
          {error ? <p className="error" role="alert">{error}</p> : <p className="muted">{t(locale, "common.loading")}</p>}
        </div>
      </Overlay>
    );
  }
  const { debt, txs } = shown;
  const { charged, paid, pct } = debtProgress(txs, debt.balance);
  const name = debt.contact?.name ?? "";
  const { st, label } = stateText(locale, debt, "full");
  const reminder = t(locale, "reminder.message", { name, from: account.name, amount: money(debt.balance) });
  const links = account.kind === "shop" && debt.balance > 0 ? reminderLinks(debt.contact?.phone, withStatementLink(locale, reminder, linkToken)) : null;
  const sent = remindedText(locale, reminded[debt.id]);
  const others = debts.filter((d) => d.contact_id === debt.contact_id && d.id !== debt.id);
  const receiptLink = receipt && isShop ? reminderLinks(debt.contact?.phone, withStatementLink(locale, t(locale, receipt.balance > 0 ? "receipt.message" : "receipt.messagePaid", { name, from: account.name, amount: money(receipt.amount), balance: money(receipt.balance) }), linkToken)) : null;

  // An undone entry and its undo cancel out, so the statement leaves both out.
  const undoneIds = new Set(txs.filter((x) => x.reverses).map((x) => x.reverses!));
  const byId = new Map(txs.map((x) => [x.id, x]));
  const remindLeft = reminderDaysLeft(debt);
  const balanceLine = debt.balance < 0 ? balanceText(locale, debt.balance, debt.currency) : t(locale, "statement.balance", { amount: money(debt.balance) });
  const statement = [
    t(locale, "statement.header", { name, from: account.name }),
    ...txs.slice().reverse().filter((x) => !x.reverses && !undoneIds.has(x.id)).map((x) => `${formatDateTime(locale, x.occurred_at)}  ${x.kind === "payment" ? "−" : "+"}${money(x.amount)}${x.note ? `  ${x.note}` : ""}`),
    balanceLine,
  ].join("\n");

  // The whole history, oldest first, for Excel or to paste somewhere.
  const methodName = (x: TxRow) => x.kind !== "payment" || !x.method ? "" : x.method === "other" && x.method_detail ? x.method_detail : t(locale, `method.${x.method as PaymentMethod}`);
  const typeName = (x: TxRow) => t(locale, x.reverses ? "tx.typeUndo" : x.kind === "payment" ? "tx.typePayment" : "tx.typeAdded");
  const signed = (x: TxRow) => (x.kind === "payment" ? -x.amount : x.amount);
  const ordered = txs.slice().sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));

  function exportHistory() {
    downloadCsv(rowsToCsv(
      [t(locale, "col.date"), t(locale, "col.type"), t(locale, "col.amount"), t(locale, "col.currency"), t(locale, "col.method"), t(locale, "col.note"), t(locale, "col.status")],
      [
        ...ordered.map((x) => [formatDateTime(locale, x.occurred_at), typeName(x), (signed(x) / 100).toFixed(2), debt.currency, methodName(x), x.note ?? "", undoneIds.has(x.id) ? t(locale, "tx.undone") : ""]),
        [t(locale, "col.balance"), "", (debt.balance / 100).toFixed(2), debt.currency, "", "", ""],
      ],
    ), csvName(name));
  }

  async function copyHistory() {
    const text = [
      t(locale, "statement.header", { name, from: account.name }),
      ...ordered.map((x) => [formatDateTime(locale, x.occurred_at), typeName(x), `${signed(x) < 0 ? "−" : "+"}${money(Math.abs(signed(x)))}`, methodName(x), x.note ?? "", undoneIds.has(x.id) ? `(${t(locale, "tx.undone")})` : ""].filter(Boolean).join("  ")),
      balanceLine,
    ].join("\n");
    try { await navigator.clipboard.writeText(text); toast(t(locale, "hist.copied")); } catch (e) { setError(errorText(locale, e)); }
  }

  async function share() {
    if (navigator.share) { await navigator.share({ text: statement }).catch(() => null); return; }
    try { await navigator.clipboard.writeText(statement); toast(t(locale, "hist.copied")); } catch (e) { setError(errorText(locale, e)); }
  }

  const saveInfo = (minor: number) => ({ key: once.for(panel, debt.id, minor, method, methodDetail, note, day), at: momentOf(day) });
  async function pay(minor: number) {
    let left = 0;
    const ok = await run(async () => { left = await recordPayment(db, debt.id, minor, method, note.trim() || undefined, methodDetail.trim() || undefined, saveInfo(minor)); }, t(locale, "toast.payment"));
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
      run(() => updateDebt(db, debt.id, { title: edit.title, contactName: edit.name, contactPhone: edit.phone, contactEmail: edit.email, currency, ...fromSchedule(schedule) }), t(locale, "toast.saved"));
      return;
    }
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    if (panel === "pay") {
      // Asking only when a payment turns an owing customer into credit; adding to existing credit is on purpose.
      if (debt.balance > 0 && minor > debt.balance) return setOverpay(minor);
      pay(minor);
    } else run(async () => addCharge(db, debt.id, minor, note.trim() || undefined, saveInfo(minor)), t(locale, "toast.saved"));
  }

  /** To the trash, with a way straight back. */
  async function remove(what: "debt" | "customer") {
    const row = { kind: what, id: what === "debt" ? debt.id : debt.contact_id };
    await (what === "debt" ? deleteDebt(db, row.id) : deleteContact(db, row.id));
    onClose();
    toast(t(locale, "trash.moved", { name }), { label: t(locale, "tx.undo"), run: async () => { await restoreFromTrash(db, row); await reload(); toast(t(locale, "trash.restored", { name })); } });
    await reload();
  }

  return (
    <Overlay place="end" onClose={onClose} locked={busy} keepOnPress={!!(amount || note)}>
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="debt-title" tabIndex={-1}>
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
              {debt.contact?.phone && <a className="muted" href={`tel:${debt.contact.phone}`}><bdi dir="ltr">{debt.contact.phone}</bdi></a>}
              {debt.contact?.email && <><br /><a className="muted" href={`mailto:${debt.contact.email}`}><bdi dir="ltr">{debt.contact.email}</bdi></a></>}
              {canEdit && debt.contact?.photo_path && <><br /><button type="button" className="link-btn" onClick={() => run(() => removeContactPhoto(db, debt.contact_id, debt.contact!.photo_path!), t(locale, "toast.saved"))}>{t(locale, "photo.remove")}</button></>}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>

        <div className="money solo">
          <div className="money-label">{t(locale, "debt.balance")}{debt.title ? <> · <bdi>{debt.title}</bdi></> : ""}</div>
          <div className={`money-value num ${debt.balance <= 0 ? "good" : "late"}`}>{debt.balance < 0 ? balanceText(locale, debt.balance, debt.currency) : debt.status === "paid" ? t(locale, "debt.paidInFull") : money(debt.balance)}</div>
          {debt.balance < 0 && <div className="money-note">{t(locale, "debt.creditNote", { name, amount: money(-debt.balance) })}</div>}
          <div className="money-bar" role="img" aria-label={`${data ? pct : 0}%`}><span className="paid" style={{ width: `${data ? pct : 0}%` }} /></div>
          <div className="money-foot">
            <span className="num">{data ? `${t(locale, "ins.paid")} ${money(paid)} / ${money(charged)}` : "\u00a0"}</span>
            <span className={`chip ${st}`}>{label}</span>
          </div>
          {debt.due_date && (debt.repeat_day || debt.remind_days != null) && (
            <div className="money-note" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
              {debt.repeat_day ? <span>↻ {t(locale, "debt.repeatEvery", { day: debt.repeat_day })}</span> : null}
              {debt.remind_days != null ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><IconBell size={14} /> {remindLabel(locale, debt.remind_days)}</span> : null}
            </div>
          )}
        </div>

        {remindLeft != null && (
          <p className="notice soon" role="status">
            <IconBell size={18} /> {remindLeft === 0 ? t(locale, "debt.remindToday") : t(locale, "debt.remindSoon", { count: remindLeft })}
          </p>
        )}

        {receiptLink && (
          <div className="notice ok" role="status" style={{ alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1 }}>✓ {t(locale, "toast.payment")}</span>
            <a className="btn btn-sm btn-primary" href={receiptLink.whatsapp} target="_blank" rel="noreferrer" onClick={() => setReceipt(null)}><IconSend size={16} /> {t(locale, "receipt.send")}</a>
          </div>
        )}

        {links && (
          <div style={{ marginBottom: 12 }}>
            <div className="cta-row">
              <a className="btn btn-soft" style={{ flex: 1 }} href={links.whatsapp} target="_blank" rel="noreferrer" onClick={() => remind(debt.id, "whatsapp")}><IconSend size={18} /> {t(locale, "reminder.whatsapp")}</a>
              <a className="btn btn-ghost" style={{ flex: 1 }} href={links.sms} onClick={() => remind(debt.id, "sms")}>{t(locale, "reminder.sms")}</a>
            </div>
            {sent && <p className="muted" style={{ margin: "6px 4px 0" }}><IconCheck size={14} /> {sent}</p>}
          </div>
        )}

        {canEdit && <div className="tabs" role="tablist" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 0 }}>
          <button role="tab" aria-selected={panel === "add"} onClick={() => { setPanel("add"); setError(null); }}>{t(locale, "debt.addMore")}</button>
          {debt.status !== "cancelled" && <button role="tab" aria-selected={panel === "pay"} onClick={() => { setPanel("pay"); setError(null); }}>{t(locale, "action.recordPayment")}</button>}
          <button role="tab" aria-selected={panel === "edit"} onClick={() => { setPanel("edit"); setError(null); }}>{t(locale, "debt.edit")}</button>
        </div>}

        {canEdit && (
          <form className="section" onSubmit={submit}>
            {panel === "edit" ? (
              <>
                <label className="field">{t(locale, "col.name")}<input required dir="auto" maxLength={200} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
                <label className="field">{t(locale, "debt.phone")}<input type="tel" dir="ltr" maxLength={60} value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></label>
                <label className="field">{t(locale, "debt.email")}<input type="email" dir="ltr" maxLength={320} value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></label>
                <label className="field">{t(locale, "debt.note")}<input dir="auto" maxLength={200} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
                <CurrencyPicker label={t(locale, "settings.currency")} value={currency} onChange={setCurrency} />
                {currency !== debt.currency && txs.length > 0 && (
                  <p className="notice soon" role="status">{t(locale, "debt.currencyWarn", { from: money(debt.balance), to: formatMoney(debt.balance, currency, locale) })}</p>
                )}
                <ScheduleFields locale={locale} value={schedule} onChange={setSchedule} />
                <div style={{ height: 14 }} />
              </>
            ) : (
              <>
                <label className="field">{t(locale, panel === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount", { cur: currencySymbol(debt.currency) })}
                  <input required autoFocus inputMode="decimal" dir="ltr" maxLength={20} value={amount} onChange={(e) => setAmount(e.target.value)} style={{ fontSize: 22, fontWeight: 700 }} />
                </label>
                {panel === "pay" && debt.balance > 0 && (
                  <div className="chips" style={{ marginBottom: 14 }}>
                    <button type="button" className="chip-btn" onClick={() => setAmount(String(debt.balance / 100))}>{t(locale, "debt.payFull")} · {money(debt.balance)}</button>
                    <button type="button" className="chip-btn" onClick={() => setAmount(String(Math.round(debt.balance / 2) / 100))}>½</button>
                  </div>
                )}
                <label className="field">{t(locale, "tx.note")}
                  <input dir="auto" value={note} maxLength={200} placeholder={t(locale, "tx.notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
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
                    <input dir="auto" value={methodDetail} maxLength={60} autoFocus onChange={(e) => setMethodDetail(e.target.value)} />
                  </label>
                )}
                <WhenField locale={locale} value={day} onChange={setDay} />
              </>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy}>{panel === "pay" ? t(locale, "action.recordPayment") : panel === "add" ? t(locale, "debt.addMore") : t(locale, "debt.save")}</button>
          </form>
        )}
        {!canEdit && error && <p className="error" role="alert">{error}</p>}

        {others.length > 0 && (
          <div className="section">
            <h3>{t(locale, "debt.others", { name })}</h3>
            <div className="list picks" style={{ marginBottom: 0 }}>
              {others.map((d) => (
                <button key={d.id} type="button" className="row-btn" onClick={() => openDebt(d.id)}>
                  <span className="row-main"><span className="row-name" dir="auto">{d.title || t(locale, "trash.debt")}</span><span className="muted">{stateText(locale, d).label}</span></span>
                  <span className={`row-amount num${d.balance < 0 ? " credit" : d.balance === 0 ? " zero" : ""}`}>{balanceText(locale, d.balance, d.currency)}</span>
                </button>
              ))}
            </div>
          </div>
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
          {!data && !error && <div aria-hidden="true"><span className="skel" style={{ height: 16, width: "60%", marginTop: 12 }} /><span className="skel" style={{ height: 16, width: "45%", marginBlock: 14 }} /></div>}
          <ul className="history">
            {txs.map((x) => {
              const by = x.created_by ? people[x.created_by] : undefined;
              // Written down on a later day than it happened.
              const later = x.recorded_at && localIsoDate(new Date(x.recorded_at)) !== localIsoDate(new Date(x.occurred_at)) ? t(locale, "tx.typedOn", { date: formatDateTime(locale, x.recorded_at) }) : null;
              const extra = [later, by].filter(Boolean).map((v) => <span key={v}> · <bdi>{v}</bdi></span>);
              if (x.reverses) {
                const orig = byId.get(x.reverses);
                return (
                  <li key={x.id}>
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "flex-start" }}><IconUndo size={18} />
                      <span>{t(locale, orig?.kind === "payment" ? "tx.undoPayment" : "tx.undoCharge")}
                        <br /><span className="muted">{formatDateTime(locale, x.occurred_at)}{orig ? ` · ${money(orig.amount)} (${formatDateTime(locale, orig.occurred_at)})` : ""}{extra}</span></span></span>
                    <span className="num muted">{x.amount > 0 ? "+" : "−"}{money(Math.abs(x.amount))}</span>
                  </li>
                );
              }
              const undone = undoneIds.has(x.id);
              return (
                <li key={x.id} style={{ flexWrap: "wrap" }}>
                  <span className={undone ? "undone" : undefined} style={{ flex: 1, minWidth: 0 }}>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")}
                    {x.method && x.kind === "payment" && <span className="muted"> · {methodName(x)}</span>}
                    <br /><span className="muted">{formatDateTime(locale, x.occurred_at)}{x.note ? <> · <bdi>{x.note}</bdi></> : ""}{extra}</span></span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                    {undone ? <span className="chip">{t(locale, "tx.undone")}</span>
                      : canEdit && <button type="button" className="undo-btn" onClick={() => setUndoId(undoId === x.id ? null : x.id)} aria-expanded={undoId === x.id}><IconUndo size={14} /> {t(locale, "tx.undo")}</button>}
                    <span className={`num ${x.kind === "payment" ? "minus" : "plus"} ${undone ? "undone" : ""}`}>{x.kind === "payment" ? "−" : "+"}{money(x.amount)}</span>
                  </span>
                  {undoId === x.id && (
                    <div role="group" aria-label={t(locale, "tx.undo")} style={{ flexBasis: "100%", marginTop: 10, padding: 12, borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--line)" }}>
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

        {canEdit && (
          <div className="cta-row remove-row">
            <button className="btn btn-sm btn-ghost" onClick={() => setAsking("debt")}><IconTrash size={16} /> {t(locale, "debt.delete")}</button>
            <button className="btn btn-sm btn-ghost" onClick={() => setAsking("customer")}><IconTrash size={16} /> {t(locale, "cust.remove")}</button>
          </div>
        )}
        {asking && (
          <ConfirmDialog locale={locale} icon={<IconTrash />}
            title={asking === "debt" ? `${t(locale, "debt.delete")} · ${name}` : t(locale, "cust.removeQ", { name })}
            body={asking === "debt" ? t(locale, "debt.deleteConfirm") : t(locale, "cust.removeBody", { name, count: others.length + 1 })}
            confirmLabel={asking === "debt" ? t(locale, "debt.delete") : t(locale, "acct.removeYes")} cancelLabel={t(locale, "debt.cancel")}
            onCancel={() => setAsking(null)} onConfirm={() => remove(asking)} />
        )}
        {overpay != null && (
          <ConfirmDialog locale={locale} tone="primary" icon={<IconCheck />}
            title={t(locale, "pay.overTitle", { name })}
            body={t(locale, "pay.overBody", { name, balance: money(debt.balance), amount: money(overpay), extra: money(overpay - debt.balance) })}
            confirmLabel={t(locale, "pay.overYes", { extra: money(overpay - debt.balance) })} cancelLabel={t(locale, "pay.overFix")}
            onCancel={() => setOverpay(null)}
            onConfirm={async () => { const m = overpay; setOverpay(null); await pay(m); }} />
        )}
      </div>
    </Overlay>
  );
}
