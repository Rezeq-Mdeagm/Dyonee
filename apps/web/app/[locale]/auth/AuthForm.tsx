"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  PASSWORD_RULES, appName, authErrorKey, isAdmin, isPasswordOk, passwordChecks, sendPasswordReset, signInWithGoogle, signInWithPassword, signUpWithPassword, t, type Locale,
} from "@dyonee/core";
import { getRememberMe, setRememberMe, siteOrigin, supabase } from "../../../lib/supabase";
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
  const [showConfirm, setShowConfirm] = useState(false);
  const [remember, setRemember] = useState(false);
  useEffect(() => { setRemember(getRememberMe()); }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Sent here after being signed out because the account is suspended.
  useEffect(() => { if (params.get("suspended")) setError(t(locale, "auth.suspended")); }, [params, locale]);
  // Coming back from Google with a refusal (for example a suspended account): say why instead of showing nothing.
  useEffect(() => {
    const from = new URLSearchParams(window.location.hash.slice(1)).get("error_description") ?? new URLSearchParams(window.location.search).get("error_description");
    if (!from) return;
    const k = authErrorKey(from);
    setError(k ? t(locale, k) : t(locale, "common.error", { message: from }));
    history.replaceState(null, "", window.location.pathname);
  }, [locale]);
  const dashboard = `/${locale}/dashboard`;

  // Already signed in (or just came back from Google)? Go straight to the app.
  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    // Everyone uses this one sign-in page; the owner's account lands on the admin page.
    const go = async () => router.replace((await isAdmin(db)) ? `/${locale}/admin` : dashboard);
    db.auth.getSession().then(({ data }) => { if (data.session) go(); });
    const { data } = db.auth.onAuthStateChange((_e, s) => { if (s) go(); });
    return () => data.subscription.unsubscribe();
  }, [router, dashboard, locale]);

  // Sign in and Create account are separate forms: switching tabs starts with empty boxes.
  function switchTab(m: Mode) {
    if (m === mode) return;
    setMode(m);
    setEmail(""); setPassword(""); setConfirm("");
    setShowPw(false); setShowConfirm(false);
    setError(null); setInfo(null);
  }

  if (!supabase) return <p className="error">{t(locale, "setup.missing")}</p>;
  const db = supabase;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (mode === "signup" && !isPasswordOk(password)) { setError(t(locale, "auth.passwordWeak")); return; }
    if (mode === "signup" && password !== confirm) { setError(t(locale, "auth.passwordMismatch")); return; }
    setBusy(true);
    try {
      if (mode === "signin") {
        setRememberMe(remember);
        await signInWithPassword(db, email, password);
      } else if (mode === "signup") {
        setRememberMe(remember);
        const { signedIn } = await signUpWithPassword(db, email, password, `${siteOrigin()}${dashboard}`);
        if (!signedIn) setInfo(t(locale, "auth.confirmEmail", { email }));
      } else {
        await sendPasswordReset(db, email, `${siteOrigin()}/${locale}/reset`);
        setInfo(t(locale, "auth.resetSent", { email }));
      }
    } catch (err) {
      const m = (err as Error).message;
      const k = authErrorKey(m);
      setError(k ? t(locale, k) : t(locale, "common.error", { message: m }));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setRememberMe(remember);
    setError(null);
    try {
      await signInWithGoogle(db, `${siteOrigin()}${dashboard}`);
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
            <button role="tab" aria-selected={mode === "signin"} onClick={() => switchTab("signin")}>{t(locale, "auth.signIn")}</button>
            <button role="tab" aria-selected={mode === "signup"} onClick={() => switchTab("signup")}>{t(locale, "auth.signUp")}</button>
          </div>
          {/* One "Remember me" for every way of signing in, Google included. */}
          <label className="check-row" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            {t(locale, "auth.remember")}
          </label>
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
              <input type={showPw ? "text" : "password"} required minLength={mode === "signup" ? 8 : 6} dir="ltr"
                aria-describedby={mode === "signup" ? "pw-rules" : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
              <EyeButton locale={locale} shown={showPw} onToggle={() => setShowPw((v) => !v)} />
            </span>
            {mode === "signup" && <PasswordRules id="pw-rules" locale={locale} password={password} />}
          </label>
        )}
        {mode === "signup" && (
          <label className="field">{t(locale, "auth.confirmPassword")}
            <span className="pw-wrap">
              <input type={showConfirm ? "text" : "password"} required minLength={8} dir="ltr" autoComplete="new-password"
                value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={confirm.length > 0 && confirm !== password} />
              <EyeButton locale={locale} shown={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
            </span>
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {info && <p className="notice ok" role="status">{info}</p>}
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

/** Live checklist under a new password: each rule turns green once it is met. */
export function PasswordRules({ id, locale, password }: { id?: string; locale: Locale; password: string }) {
  const checks = passwordChecks(password);
  return (
    <ul id={id} className="pw-rules" aria-live="polite">
      {PASSWORD_RULES.map((r) => (
        <li key={r} className={checks[r] ? "ok" : undefined}>
          <span aria-hidden="true">{checks[r] ? "✓" : "○"}</span> {t(locale, `auth.rule.${r}`)}
        </li>
      ))}
    </ul>
  );
}
