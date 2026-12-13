"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  appName, sendPasswordReset, signInWithGoogle, signInWithPassword, signUpWithPassword, t, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { GoogleLogo, Logo } from "../../components/Icons";

type Mode = "signin" | "signup" | "forgot";

export function AuthForm({ locale }: { locale: Locale }) {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    setBusy(true);
    setError(null);
    setInfo(null);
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
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    try {
      await signInWithGoogle(db, `${window.location.origin}${dashboard}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const title = mode === "signup" ? t(locale, "auth.welcomeNew") : mode === "forgot" ? t(locale, "auth.forgot") : t(locale, "auth.welcome");

  return (
    <div className="card auth-card">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}><Logo size={40} /><b style={{ fontSize: 20 }}>{appName(locale)}</b></div>
      <h1 style={{ fontSize: 26, marginTop: 10 }}>{title}</h1>

      {mode !== "forgot" && (
        <>
          {/* A two-way switch, not ARIA tabs: tabs would also need arrow keys and tab panels. */}
          <div className="tabs" role="group">
            <button type="button" aria-pressed={mode === "signin"} onClick={() => setMode("signin")}>{t(locale, "auth.signIn")}</button>
            <button type="button" aria-pressed={mode === "signup"} onClick={() => setMode("signup")}>{t(locale, "auth.signUp")}</button>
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
          // The show/hide button sits outside the <label>, so the field is read as "Password", not "Password Show password".
          <div className="field">
            <label htmlFor="auth-password">{t(locale, "auth.password")}</label>
            <span className="pw-wrap">
              <input id="auth-password" type={showPw ? "text" : "password"} required minLength={6} dir="ltr"
                aria-describedby={mode === "signup" ? "auth-password-hint" : undefined}
                autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShowPw((v) => !v)} aria-pressed={showPw}>{t(locale, "auth.showPassword")}</button>
            </span>
            {mode === "signup" && <span className="hint" id="auth-password-hint">{t(locale, "auth.passwordHint")}</span>}
          </div>
        )}
        {error && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
        {info && <p className="chip ok" role="status" style={{ display: "block", padding: 12, borderRadius: 12, fontSize: 14 }}>{info}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {mode === "signin" ? t(locale, "auth.signIn") : mode === "signup" ? t(locale, "auth.signUp") : t(locale, "auth.sendLink")}
        </button>
      </form>

      <p className="muted" style={{ textAlign: "center", marginBottom: 0 }}>
        {mode === "signin" && <button type="button" className="btn btn-sm" style={{ background: "none", color: "var(--primary)" }} onClick={() => setMode("forgot")}>{t(locale, "auth.forgot")}</button>}
        {mode === "forgot" && <button type="button" className="btn btn-sm" style={{ background: "none", color: "var(--primary)" }} onClick={() => setMode("signin")}>{t(locale, "common.back")}</button>}
      </p>
    </div>
  );
}
