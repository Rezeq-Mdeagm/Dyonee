"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendLoginCode, t, verifyLoginCode, type Locale } from "@dyonee/core";

export function SignIn({ db, locale }: { db: SupabaseClient; locale: Locale }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!sent) {
        await sendLoginCode(db, email);
        setSent(true);
      } else {
        await verifyLoginCode(db, email, code);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit}>
      <h1 style={{ marginTop: 0 }}>{t(locale, "auth.title")}</h1>
      <p className="muted">{sent ? t(locale, "auth.codeSent", { email }) : t(locale, "auth.subtitle")}</p>
      {!sent ? (
        <label className="field">
          {t(locale, "auth.email")}
          <input type="email" required autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      ) : (
        <label className="field">
          {t(locale, "auth.code")}
          <input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6,8}" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
      )}
      {error && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>{sent ? t(locale, "auth.verify") : t(locale, "auth.sendCode")}</button>
        {sent && <button type="button" className="btn btn-ghost inline" onClick={() => { setSent(false); setCode(""); }}>{t(locale, "auth.changeEmail")}</button>}
      </div>
    </form>
  );
}
