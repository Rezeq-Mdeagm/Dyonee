"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDebt, t, toMinor, type AccountRow, type Locale } from "@dyonee/core";

export function AddDebtForm({ db, locale, account, onDone }: {
  db: SupabaseClient; locale: Locale; account: AccountRow; onDone: (newId: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    setBusy(true);
    setError(null);
    try {
      const id = await addDebt(db, {
        accountId: account.id,
        contactName: name,
        contactPhone: phone,
        direction: account.kind === "shop" ? "owed_to_me" : "i_owe",
        title,
        amount: minor,
        dueDate: due || null,
      });
      onDone(id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ marginTop: 0 }}>{t(locale, "debt.new")}</h2>
      <label className="field">{t(locale, account.kind === "shop" ? "debt.customerName" : "debt.creditorName")}
        <input required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">{t(locale, "debt.phone")}
        <input type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label className="field">{t(locale, "debt.amount")}
        <input required inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label className="field">{t(locale, "debt.dueDate")}
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <label className="field">{t(locale, "debt.note")}
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>{t(locale, "debt.save")}</button>
        <button type="button" className="btn btn-ghost inline" onClick={() => onDone(null)}>{t(locale, "debt.cancel")}</button>
      </div>
    </form>
  );
}
