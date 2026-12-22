"use client";

import { useEffect, useState, type ReactNode } from "react";
import { errorText, type Locale } from "@dyonee/core";

/** A centered "are you sure?" box. Danger tone for steps that can't be undone, primary for friendly questions. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, onConfirm, onCancel, locale = "en", tone = "danger", icon = "!", secondary }: {
  title: string; body: string; confirmLabel: string; cancelLabel: string; onConfirm: () => Promise<void>; onCancel: () => void;
  locale?: Locale; tone?: "danger" | "primary"; icon?: ReactNode; secondary?: { label: string; onClick: () => Promise<void> };
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(errorText(locale, e)); setBusy(false); }
  }

  const iconStyle = tone === "danger"
    ? { background: "var(--overdue-bg)", color: "var(--overdue)" }
    : { background: "var(--primary-soft)", color: "var(--primary)" };

  return (
    <div className="overlay center" style={{ zIndex: 60 }} onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
        <span className="avatar" aria-hidden="true" style={{ margin: "0 auto", width: 56, height: 56, fontSize: 26, ...iconStyle }}>{icon}</span>
        <h2 id="confirm-title" style={{ marginTop: 14 }}>{title}</h2>
        <p id="confirm-desc">{body}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {secondary ? (
          <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
            <button className={`btn btn-block ${tone === "danger" ? "btn-danger" : "btn-primary"}`} autoFocus disabled={busy} onClick={() => run(onConfirm)}>{confirmLabel}</button>
            <button className="btn btn-soft btn-block" disabled={busy} onClick={() => run(secondary.onClick)}>{secondary.label}</button>
            <button className="btn btn-ghost btn-block" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          </div>
        ) : (
          <div className="cta-row" style={{ marginTop: 18 }}>
            <button className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"}`} autoFocus={tone !== "danger"} disabled={busy} onClick={() => run(onConfirm)}>{confirmLabel}</button>
            <button className="btn btn-ghost" autoFocus={tone === "danger"} disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          </div>
        )}
      </div>
    </div>
  );
}
