"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_CURRENCY, QUICK_AMOUNTS, addCharge, addDebt, asSaveError, currencySymbol, findContacts, formatMoney, knownContacts, localIsoDate, momentOf, onceKey, saveErrorText, t, toMinor,
  type CurrencyCode, type KnownContact, latinDigits, latinNumbers,
} from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconClose, IconUsers } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";
import { Avatar } from "./Avatar";
import { CurrencyPicker } from "./Totals";
import { ConfirmDialog } from "./ConfirmDialog";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, type Schedule } from "./ScheduleFields";
import { WhenField } from "./WhenField";

export function AddDebtModal({ db, locale, account, debts, onClose }: AppCtx & { db: SupabaseClient; onClose: (newId: string | null) => void }) {
  const [name, setName] = useState("");
  /** the existing customer this debt is for, once picked from the list */
  const [picked, setPicked] = useState<KnownContact | null>(null);
  /** "someone else with the same name" was chosen */
  const [newPerson, setNewPerson] = useState(false);
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(localIsoDate());
  const [schedule, setSchedule] = useState<Schedule>(NO_SCHEDULE);
  const [email, setEmail] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const once = useRef(onceKey()).current;
  const amountRef = useRef<HTMLInputElement>(null);
  // Chrome on Android can open the phone's contact list from a web page.
  const canPickContact = typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window;

  async function pickContact() {
    try {
      const nav = navigator as Navigator & { contacts: { select: (p: string[], o: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]> } };
      const [c] = await nav.contacts.select(["name", "tel", "email"], { multiple: false });
      if (!c) return;
      if (c.name?.[0]) typeName(c.name[0]);
      if (c.tel?.[0]) setPhone(c.tel[0].replace(/[^\d+]/g, ""));
      if (c.email?.[0]) setEmail(c.email[0]);
    } catch { /* closed without picking */ }
  }

  // Existing people, so a repeat customer is picked instead of typed again. Two people can have the same name: the phone number tells them apart.
  const contacts = useMemo(() => knownContacts(debts), [debts]);
  const { same, similar } = useMemo(() => findContacts(contacts, name), [contacts, name]);
  // One person with exactly this name is almost always who is meant.
  const match = newPerson ? null : picked ?? (same.length === 1 ? same[0]! : null);
  const choices = match || newPerson ? [] : same.length > 1 ? same : similar;

  function typeName(v: string) { setName(v); setPicked(null); setNewPerson(false); }

  // The open debt we would add to, when this person already exists (same currency only).
  const openDebt = match
    ? debts.find((d) => d.contact_id === match.id && (d.status === "open" || d.balance < 0) && (d.currency ?? DEFAULT_CURRENCY) === currency)
    : undefined;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(t(locale, "common.nameRequired"));
    // Empty or 0 adds a new customer with nothing owed yet.
    const minor = amount.trim() === "" ? 0 : toMinor(amount);
    if (minor == null) return setError(t(locale, "common.invalidAmount"));
    setError(null);
    if (match && minor === 0) return setError(t(locale, "add.alreadyThere", { name: match.name }));
    if (match) return setAsking(true);
    createNew().catch(() => null); // the error is already on the screen
  }

  const minor = amount.trim() === "" ? 0 : toMinor(amount) ?? 0;

  async function createNew() {
    setBusy(true);
    setError(null);
    try {
      const debt = {
        accountId: account.id, contactName: match?.name ?? name, contactPhone: match ? undefined : phone, contactEmail: match ? undefined : email,
        contactId: match?.id ?? null, direction: account.kind === "shop" ? "owed_to_me" as const : "i_owe" as const,
        title, amount: minor, currency, ...fromSchedule(schedule),
      };
      const id = await addDebt(db, debt, { key: once.for(debt, day), at: momentOf(day) });
      onClose(id);
    } catch (err) {
      setError(saveErrorText(locale, err));
      setBusy(false);
      throw asSaveError(err);
    }
  }

  async function addToOpen() {
    if (!openDebt) return createNew();
    try {
      await addCharge(db, openDebt.id, minor, title || undefined, { key: once.for(openDebt.id, minor, title, day), at: momentOf(day) });
    } catch (err) { throw asSaveError(err); }
    onClose(openDebt.id);
  }

  return (
    <Overlay place="end" onClose={() => onClose(null)} locked={busy} keepOnPress={!!(name || amount || title || phone)}>
      <form className="drawer" role="dialog" aria-modal="true" aria-labelledby="add-title" tabIndex={-1} onSubmit={submit}>
        <div className="drawer-head">
          <h2 id="add-title">{t(locale, "debt.new")}</h2>
          <button type="button" className="icon-btn" onClick={() => onClose(null)} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>
        <div className="section">
          <label className="field">{t(locale, account.kind === "shop" ? "debt.customerName" : "debt.creditorName")}
            <input required autoFocus dir="auto" value={name} maxLength={200} onChange={(e) => typeName(e.target.value)} autoComplete="off" />
          </label>
          {choices.length > 0 && (
            <div className="list picks" role="group" aria-label={t(locale, "add.existing")}>
              {choices.map((c) => (
                <button type="button" key={c.id} className="row-btn" onClick={() => { setPicked(c); setName(c.name); amountRef.current?.focus(); }}>
                  <Avatar name={c.name} photo={c.photo} size={34} />
                  <span className="row-main"><span className="row-name" dir="auto">{c.name}</span>{c.phone && <span className="muted"><bdi dir="ltr">{c.phone}</bdi></span>}</span>
                </button>
              ))}
              {same.length > 1 && <button type="button" className="row-btn new" onClick={() => setNewPerson(true)}>+ {t(locale, "add.otherPerson")}</button>}
            </div>
          )}
          {match && (
            <div className="picked-who">
              <Avatar name={match.name} photo={match.photo} size={34} />
              <span style={{ flex: "1 0 120px" }}><b>{t(locale, "add.existing")}</b>{match.phone && <><br /><bdi dir="ltr" className="muted">{match.phone}</bdi></>}</span>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setPicked(null); setNewPerson(true); }}>{t(locale, "add.otherPerson")}</button>
            </div>
          )}
          {newPerson && same.length > 0 && <p className="hint" style={{ marginTop: 0 }}>{t(locale, "add.newPerson")}</p>}
          {!match && (
            <>
              {canPickContact && <button type="button" className="btn btn-sm btn-soft" style={{ marginBottom: 14 }} onClick={pickContact}><IconUsers size={18} /> {t(locale, "contacts.pick")}</button>}
              <label className="field">{t(locale, "debt.phone")}
                <input type="tel" dir="ltr" value={phone} maxLength={60} onChange={(e) => setPhone(latinDigits(e.target.value))} autoComplete="off" />
              </label>
              <label className="field" style={{ marginBottom: 0 }}>{t(locale, "debt.email")}
                <input type="email" dir="ltr" value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
              </label>
            </>
          )}
        </div>
        <div className="section">
          <CurrencyPicker label={t(locale, "settings.currency")} value={currency} onChange={setCurrency} />
          <label className="field">{t(locale, "debt.amount", { cur: currencySymbol(currency) })}
            <input ref={amountRef} inputMode="decimal" dir="ltr" placeholder="0" value={amount} maxLength={20} onChange={(e) => setAmount(latinNumbers(e.target.value))} style={{ fontSize: 22, fontWeight: 700 }} />
            <span className="hint">{t(locale, "add.zeroHint")}</span>
          </label>
          <div className="chips">
            {QUICK_AMOUNTS.map((a) => <button type="button" key={a} className="chip-btn" onClick={() => setAmount(String(a / 100))}>{formatMoney(a, currency, locale)}</button>)}
          </div>
        </div>
        <div className="section">
          <label className="field">{t(locale, "debt.note")}
            <input dir="auto" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <WhenField locale={locale} value={day} onChange={setDay} />
        </div>
        <div className="section">
          <ScheduleFields locale={locale} value={schedule} onChange={setSchedule} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{t(locale, "debt.save")}</button>
      </form>
      {asking && match && (() => {
        const money = (v: number) => formatMoney(v, currency, locale);
        return (
          <ConfirmDialog locale={locale} tone="primary" icon={<IconUsers />}
            title={t(locale, "add.existsTitle", { name: match.name })}
            body={openDebt
              ? t(locale, "add.existsBody", { name: match.name, amount: money(minor), total: money(openDebt.balance + minor) })
              : t(locale, "add.existsBodyNew", { name: match.name, amount: money(minor) })}
            confirmLabel={openDebt ? t(locale, "add.addToExisting", { name: match.name }) : t(locale, "add.addForThem")}
            secondary={openDebt ? { label: t(locale, "add.addAsSeparate"), onClick: createNew } : undefined}
            third={{ label: t(locale, "add.otherPerson"), onClick: () => { setAsking(false); setPicked(null); setNewPerson(true); } }}
            cancelLabel={t(locale, "debt.cancel")}
            onConfirm={addToOpen} onCancel={() => setAsking(false)} />
        );
      })()}
    </Overlay>
  );
}
