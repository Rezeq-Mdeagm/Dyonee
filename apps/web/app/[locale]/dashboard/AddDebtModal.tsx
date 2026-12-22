"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText, currencySymbol, DEFAULT_CURRENCY, QUICK_AMOUNTS, addCharge, addDebt, formatMoney, t, toMinor, type CurrencyCode } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconClose, IconUsers } from "../../components/Icons";
import { CurrencyPicker } from "./Totals";
import { ConfirmDialog } from "./ConfirmDialog";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, type Schedule } from "./ScheduleFields";

export function AddDebtModal({ db, locale, account, debts, onClose }: AppCtx & { db: SupabaseClient; onClose: (newId: string | null) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState<Schedule>(NO_SCHEDULE);
  const [email, setEmail] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  // Chrome on Android can open the phone's contact list from a web page.
  const canPickContact = typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window;

  async function pickContact() {
    try {
      const nav = navigator as Navigator & { contacts: { select: (p: string[], o: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]> } };
      const [c] = await nav.contacts.select(["name", "tel", "email"], { multiple: false });
      if (!c) return;
      if (c.name?.[0]) setName(c.name[0]);
      if (c.tel?.[0]) setPhone(c.tel[0].replace(/[^\d+]/g, ""));
      if (c.email?.[0]) setEmail(c.email[0]);
    } catch { /* closed without picking */ }
  }

  // Existing people, so a repeat customer is picked instead of typed again.
  const contacts = useMemo(() => {
    const map = new Map<string, { id: string; name: string; phone: string | null }>();
    for (const d of debts) if (d.contact) map.set(d.contact_id, { id: d.contact_id, name: d.contact.name, phone: d.contact.phone });
    return [...map.values()];
  }, [debts]);
  const match = contacts.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());


  // The open debt we would add to, when this person already exists (same currency first).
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
    return createNew();
  }

  async function createNew() {
    const minor = amount.trim() === "" ? 0 : toMinor(amount) ?? 0;
    setBusy(true);
    setError(null);
    try {
      const id = await addDebt(db, {
        accountId: account.id, contactName: match?.name ?? name, contactPhone: match ? undefined : phone, contactEmail: match ? undefined : email,
        contactId: match?.id ?? null, direction: account.kind === "shop" ? "owed_to_me" : "i_owe",
        title, amount: minor, currency, ...fromSchedule(schedule),
      });
      onClose(id);
    } catch (err) {
      setError(errorText(locale, err));
      setBusy(false);
      throw err;
    }
  }

  async function addToOpen() {
    if (!openDebt) return createNew();
    await addCharge(db, openDebt.id, toMinor(amount)!, title || undefined);
    onClose(openDebt.id);
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(null); }}>
      <form className="drawer" role="dialog" aria-modal="true" aria-labelledby="add-title" onSubmit={submit}
        onKeyDown={(e) => { if (e.key === "Escape") onClose(null); }}>
        <div className="drawer-head">
          <h2 id="add-title">{t(locale, "debt.new")}</h2>
          <button type="button" className="icon-btn" onClick={() => onClose(null)} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>
        <div className="section">
          <label className="field">{t(locale, account.kind === "shop" ? "debt.customerName" : "debt.creditorName")}
            <input required autoFocus list="contacts" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            <datalist id="contacts">{contacts.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            {match && <span className="hint">✓ {match.phone ?? ""}</span>}
          </label>
          {canPickContact && <button type="button" className="btn btn-sm btn-soft" style={{ marginBottom: 14 }} onClick={pickContact}><IconUsers size={18} /> {t(locale, "contacts.pick")}</button>}
          {!match && (
            <label className="field">{t(locale, "debt.phone")}
              <input type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </label>
          )}
          {!match && (
            <label className="field" style={{ marginBottom: 0 }}>{t(locale, "debt.email")}
              <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </label>
          )}
        </div>
        <div className="section">
          <CurrencyPicker label={t(locale, "settings.currency")} value={currency} onChange={setCurrency} />
          <label className="field">{t(locale, "debt.amount", { cur: currencySymbol(currency) })}
            <input inputMode="decimal" dir="ltr" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ fontSize: 22, fontWeight: 700 }} />
            <span className="hint">{t(locale, "add.zeroHint")}</span>
          </label>
          <div className="chips">
            {QUICK_AMOUNTS.map((a) => <button type="button" key={a} className="chip-btn" onClick={() => setAmount(String(a / 100))}>{formatMoney(a, currency, locale)}</button>)}
          </div>
        </div>
        <div className="section">
          <label className="field" style={{ marginBottom: 0 }}>{t(locale, "debt.note")}
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </div>
        <div className="section">
          <ScheduleFields locale={locale} value={schedule} onChange={setSchedule} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{t(locale, "debt.save")}</button>
      </form>
      {asking && match && (() => {
        const minor = toMinor(amount) ?? 0;
        const money = (v: number) => formatMoney(v, currency, locale);
        return (
          <ConfirmDialog locale={locale} tone="primary" icon={<IconUsers />}
            title={t(locale, "add.existsTitle", { name: match.name })}
            body={openDebt
              ? t(locale, "add.existsBody", { name: match.name, amount: money(minor), total: money(openDebt.balance + minor) })
              : t(locale, "add.existsBodyNew", { name: match.name, amount: money(minor) })}
            confirmLabel={openDebt ? t(locale, "add.addToExisting", { name: match.name }) : t(locale, "add.addForThem")}
            secondary={openDebt ? { label: t(locale, "add.addAsSeparate"), onClick: createNew } : undefined}
            cancelLabel={t(locale, "debt.cancel")}
            onConfirm={addToOpen} onCancel={() => setAsking(false)} />
        );
      })()}
    </div>
  );
}
