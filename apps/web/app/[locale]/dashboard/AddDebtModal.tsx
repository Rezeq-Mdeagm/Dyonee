"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { QUICK_AMOUNTS, addDebt, formatMoney, t, toMinor } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconClose } from "../../components/Icons";
import { ScheduleFields, fromSchedule, type Schedule } from "./ScheduleFields";

export function AddDebtModal({ db, locale, account, debts, onClose }: AppCtx & { db: SupabaseClient; onClose: (newId: string | null) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState<Schedule>({ repeat: "", remind: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Existing people, so a repeat customer is picked instead of typed again.
  const contacts = useMemo(() => {
    const map = new Map<string, { id: string; name: string; phone: string | null }>();
    for (const d of debts) if (d.contact) map.set(d.contact_id, { id: d.contact_id, name: d.contact.name, phone: d.contact.phone });
    return [...map.values()];
  }, [debts]);
  const match = contacts.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());

  const in7 = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    setBusy(true);
    setError(null);
    try {
      const id = await addDebt(db, {
        accountId: account.id, contactName: match?.name ?? name, contactPhone: match ? undefined : phone,
        contactId: match?.id ?? null, direction: account.kind === "shop" ? "owed_to_me" : "i_owe",
        title, amount: minor, dueDate: due || null, ...fromSchedule(schedule),
      });
      onClose(id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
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
          {!match && (
            <label className="field">{t(locale, "debt.phone")}
              <input type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </label>
          )}
        </div>
        <div className="section">
          <label className="field">{t(locale, "debt.amount")}
            <input required inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ fontSize: 22, fontWeight: 700 }} />
          </label>
          <div className="chips">
            {QUICK_AMOUNTS.map((a) => <button type="button" key={a} className="chip-btn" onClick={() => setAmount(String(a / 100))}>{formatMoney(a, account.currency, locale)}</button>)}
          </div>
        </div>
        <div className="section">
          <label className="field">{t(locale, "debt.dueDate")}
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <div className="chips">
            <button type="button" className="chip-btn" aria-pressed={due === in7} onClick={() => setDue(in7)}>+7</button>
            <button type="button" className="chip-btn" aria-pressed={due === in30} onClick={() => setDue(in30)}>+30</button>
            <button type="button" className="chip-btn" aria-pressed={!due} onClick={() => setDue("")}>{t(locale, "debt.noDue")}</button>
          </div>
          <label className="field" style={{ marginTop: 14, marginBottom: 0 }}>{t(locale, "debt.note")}
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </div>
        <div className="section">
          <ScheduleFields locale={locale} value={schedule} onChange={setSchedule} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{t(locale, "debt.save")}</button>
      </form>
    </div>
  );
}
