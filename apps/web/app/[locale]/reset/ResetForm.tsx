"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authErrorKey, isPasswordOk, t, updatePassword, type Locale } from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { EyeButton, PasswordRules } from "../auth/AuthForm";

/** Opened from the password reset email; supabase-js signs in from the link first. */
export function ResetForm({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    if (!isPasswordOk(password)) { setError(t(locale, "auth.passwordWeak")); return; }
    if (password !== confirm) { setError(t(locale, "auth.passwordMismatch")); return; }
    setBusy(true);
    setError(null);
    try {
      await updatePassword(supabase, password);
      router.replace(`/${locale}/dashboard`);
    } catch (err) {
      const m = (err as Error).message;
      const k = authErrorKey(m);
      setError(k ? t(locale, k) : t(locale, "common.error", { message: m }));
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit}>
      <h1 style={{ fontSize: 26, marginBottom: 16 }}>{t(locale, "auth.newPassword")}</h1>
      <label className="field">{t(locale, "auth.newPassword")}
        <span className="pw-wrap">
          <input type={showPw ? "text" : "password"} required minLength={8} autoComplete="new-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} />
          <EyeButton locale={locale} shown={showPw} onToggle={() => setShowPw((v) => !v)} />
        </span>
        <PasswordRules locale={locale} password={password} />
      </label>
      <label className="field">{t(locale, "auth.confirmPassword")}
        <span className="pw-wrap">
          <input type={showConfirm ? "text" : "password"} required minLength={8} autoComplete="new-password" dir="ltr" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <EyeButton locale={locale} shown={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
        </span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{t(locale, "auth.savePassword")}</button>
    </form>
  );
}
