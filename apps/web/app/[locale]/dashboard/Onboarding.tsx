"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAccount, t, type AccountKind, type Locale } from "@dyonee/core";

export function Onboarding({ db, locale, onCreated }: { db: SupabaseClient; locale: Locale; onCreated: (id: string) => void }) {
  const [kind, setKind] = useState<AccountKind>("shop");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(await createAccount(db, kind, name, locale));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit}>
      <h1 style={{ marginTop: 0 }}>{t(locale, "onb.title")}</h1>
      <p className="muted">{t(locale, "onb.question")}</p>
      <div className="choice">
        {(["shop", "personal"] as const).map((k) => (
          <label key={k}>
            <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
            <span>
              <b>{t(locale, k === "shop" ? "mode.shop" : "mode.personal")}</b>
              <br />
              <span className="muted">{t(locale, k === "shop" ? "onb.shopDesc" : "onb.personalDesc")}</span>
            </span>
          </label>
        ))}
      </div>
      <label className="field">
        {t(locale, "onb.name")}
        <input required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
      <button className="btn btn-primary" disabled={busy}>{t(locale, "onb.create")}</button>
    </form>
  );
}
