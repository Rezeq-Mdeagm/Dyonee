"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendLoginLink, t, type Locale } from "@dyonee/core";

/** Emails a sign-in link. Opening it returns here, and supabase-js finishes sign-in from the URL. */
export function SignIn({ db, locale }: { db: SupabaseClient; locale: Locale }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendLoginLink(db, email, `${window.location.origin}/${locale}/dashboard`);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit}>
      <h1 style={{ marginTop: 0 }}>{t(locale, "auth.title")}</h1>
      {sent ? (
        <>
          <p role="status">{t(locale, "auth.linkSent", { email })}</p>
          <button type="button" className="btn btn-ghost inline" onClick={() => setSent(false)}>{t(locale, "auth.changeEmail")}</button>
        </>
      ) : (
        <>
          <p className="muted">{t(locale, "auth.subtitleLink")}</p>
          <label className="field">
            {t(locale, "auth.email")}
            <input type="email" required autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
          <button className="btn btn-primary" disabled={busy}>{t(locale, "auth.sendLink")}</button>
        </>
      )}
    </form>
  );
}
