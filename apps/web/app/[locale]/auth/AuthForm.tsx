"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  appName, sendPasswordReset, signInWithGoogle, signInWithPassword, signUpWithPassword, t, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { GoogleLogo, IconEye, IconEyeOff, Logo } from "../../components/Icons";

type Mode = "signin" | "signup" | "forgot";

export function AuthForm({ locale }: { locale: Locale }) {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const dashboard = `/${locale}/dashboard`;

  // Already signed in (or just came back from Google)? Go straight to the app.
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace(dashboard); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { if (s) router.replace(dashboard); });
    return () => data.subscription.unsubscribe();
  }, [router, dashboard]);

  if (!supabase) return <p className="error">{t(locale, "setup.missing")}</p>;
  const db = supabase;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (mode === "signup" && password !== confirm) { setError(t(locale, "auth.passwordMismatch")); return; }
    setBusy(true);
    try {
      if (mode === "signin") {
        await signInWithPassword(db, email, password);
      } else if (mode === "signup") {
        const { signedIn } = await signUpWithPassword(db, email, password, `${window.location.origin}${dashboard}`);
        if (!signedIn) setInfo(t(locale, "auth.confirmEmail", { email }));
      } else {
        await sendPasswordReset(db, email, `${window.location.origin}/${locale}/reset`);
        setInfo(t(locale, "auth.resetSent", { email }));
      }
    } catch (err) {
      setError(t(locale, "common.error", { message: (err as Error).message }));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    try {
      await signInWithGoogle(db, `${window.location.origin}${dashboard}`);
    } catch (err) {
      setError(t(locale, "common.error", { message: (err as Error).message }));
    }
  }

  const title = mode === "signup" ? t(locale, "auth.welcomeNew") : mode === "forgot" ? t(locale, "auth.forgot") : t(locale, "auth.welcome");

  return (
    <div className="card auth-card">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}><Logo size={40} /><b style={{ fontSize: 20 }}>{appName(locale)}</b></div>
      <h1 style={{ fontSize: 26, marginTop: 10 }}>{title}</h1>

      {mode !== "forgot" && (
        <>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={mode === "signin"} onClick={() => setMode("signin")}>{t(locale, "auth.signIn")}</button>
            <button role="tab" aria-selected={mode === "signup"} onClick={() => setMode("signup")}>{t(locale, "auth.signUp")}</button>
          </div>
          <button type="button" className="btn google-btn btn-block" onClick={google}><GoogleLogo /> {t(locale, "auth.google")}</button>
          <div className="divider">{t(locale, "auth.or")}</div>
        </>
      )}

      <form onSubmit={submit} style={{ marginTop: mode === "forgot" ? 16 : 0 }}>
        <label className="field">{t(locale, "auth.email")}
          <input type="email" required autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== "forgot" && (
          <label className="field">{t(locale, "auth.password")}
            <span className="pw-wrap">
              <input type={showPw ? "text" : "password"} required minLength={6} dir="ltr"
                autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
              <EyeButton locale={locale} shown={showPw} onToggle={() => setShowPw((v) => !v)} />
            </span>
            {mode === "signup" && <span className="hint">{t(locale, "auth.passwordHint")}</span>}
          </label>
        )}
        {mode === "signup" && (
          <label className="field">{t(locale, "auth.confirmPassword")}
            <span className="pw-wrap">
              <input type={showPw ? "text" : "password"} required minLength={6} dir="ltr" autoComplete="new-password"
                value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={confirm.length > 0 && confirm !== password} />
              <EyeButton locale={locale} shown={showPw} onToggle={() => setShowPw((v) => !v)} />
            </span>
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {info && <p className="chip ok" role="status" style={{ display: "block", padding: 12, borderRadius: 12, fontSize: 14 }}>{info}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {mode === "signin" ? t(locale, "auth.signIn") : mode === "signup" ? t(locale, "auth.signUp") : t(locale, "auth.sendLink")}
        </button>
      </form>

      <p className="muted" style={{ textAlign: "center", marginBottom: 0 }}>
        {mode === "signin" && <button className="btn btn-sm" style={{ background: "none", color: "var(--primary)" }} onClick={() => setMode("forgot")}>{t(locale, "auth.forgot")}</button>}
        {mode === "forgot" && <button className="btn btn-sm" style={{ background: "none", color: "var(--primary)" }} onClick={() => setMode("signin")}>{t(locale, "common.back")}</button>}
      </p>
    </div>
  );
}

/** Eye icon inside a password box: shows or hides what was typed. */
export function EyeButton({ locale, shown, onToggle }: { locale: Locale; shown: boolean; onToggle: () => void }) {
  const label = t(locale, shown ? "auth.hidePassword" : "auth.showPassword");
  return (
    <button type="button" onClick={onToggle} aria-pressed={shown} aria-label={label} title={label}>
      {shown ? <IconEyeOff size={20} /> : <IconEye size={20} />}
    </button>
  );
}
