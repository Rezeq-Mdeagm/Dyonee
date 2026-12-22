"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAccount, errorText, t, type AccountKind, type Locale } from "@dyonee/core";

export function Onboarding({ db, locale, onCreated, onCancel }: {
  db: SupabaseClient; locale: Locale; onCreated: (id: string) => void; onCancel?: () => void;
}) {
  const [kind, setKind] = useState<AccountKind>("shop");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(t(locale, "common.nameRequired"));
    setBusy(true);
    setError(null);
    try { onCreated(await createAccount(db, kind, name, locale)); }
    catch (err) { setError(errorText(locale, err)); setBusy(false); }
  }

  return (
    <form className="card auth-card" onSubmit={submit}>
      <h1 style={{ fontSize: 26 }}>{t(locale, "onb.title")}</h1>
      <p className="muted" id="onb-kind">{t(locale, "onb.question")}</p>
      <div role="radiogroup" aria-labelledby="onb-kind" style={{ display: "grid", gap: 10, marginBottom: 16 }}>
        {(["shop", "personal"] as const).map((k) => (
          <label key={k} className="section" style={{ display: "flex", gap: 12, cursor: "pointer", margin: 0, borderColor: kind === k ? "var(--primary)" : undefined, borderWidth: 2 }}>
            <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
            <span><b>{t(locale, k === "shop" ? "mode.shop" : "mode.personal")}</b><br /><span className="muted">{t(locale, k === "shop" ? "onb.shopDesc" : "onb.personalDesc")}</span></span>
          </label>
        ))}
      </div>
      <label className="field">{t(locale, "onb.name")}
        <input required dir="auto" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="cta-row">
        <button className="btn btn-primary" disabled={busy}>{t(locale, "onb.create")}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>{t(locale, "debt.cancel")}</button>}
      </div>
    </form>
  );
}
