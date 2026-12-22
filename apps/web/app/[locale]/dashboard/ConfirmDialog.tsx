"use client";

import { useState, type ReactNode } from "react";
import { errorText, t, type Locale } from "@dyonee/core";
import { Overlay } from "../../components/Overlay";

/** A centered "are you sure?" box. Danger tone for steps that can't be undone, primary for friendly questions. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, onConfirm, onCancel, locale = "en", tone = "danger", icon = "!", secondary, third, typeToConfirm }: {
  title: string; body: ReactNode; confirmLabel: string; cancelLabel: string; onConfirm: () => Promise<void>; onCancel: () => void;
  locale?: Locale; tone?: "danger" | "primary"; icon?: ReactNode;
  secondary?: { label: string; onClick: () => Promise<void> };
  third?: { label: string; onClick: () => void };
  /** for the few things that are gone for good: the button works only after this was typed */
  typeToConfirm?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const blocked = busy || (!!typeToConfirm && typed.trim() !== typeToConfirm.trim());

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(errorText(locale, e)); setBusy(false); }
  }

  const iconStyle = tone === "danger"
    ? { background: "var(--overdue-bg)", color: "var(--overdue)" }
    : { background: "var(--primary-soft)", color: "var(--primary)" };

  return (
    <Overlay onClose={onCancel} locked={busy} style={{ zIndex: 60 }}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc" tabIndex={-1}>
        <span className="avatar" aria-hidden="true" style={{ margin: "0 auto", width: 56, height: 56, fontSize: 26, ...iconStyle }}>{icon}</span>
        <h2 id="confirm-title" style={{ marginTop: 14 }}>{title}</h2>
        <div id="confirm-desc" style={{ marginBlock: 12 }}>{body}</div>
        {typeToConfirm && (
          <label className="field" style={{ textAlign: "start" }}>{t(locale, "acct.typeName", { name: typeToConfirm })}
            <input dir="auto" autoFocus autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {secondary || third ? (
          <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
            <button className={`btn btn-block ${tone === "danger" ? "btn-danger" : "btn-primary"}`} autoFocus disabled={blocked} onClick={() => run(onConfirm)}>{confirmLabel}</button>
            {secondary && <button className="btn btn-soft btn-block" disabled={busy} onClick={() => run(secondary.onClick)}>{secondary.label}</button>}
            {third && <button className="btn btn-soft btn-block" disabled={busy} onClick={third.onClick}>{third.label}</button>}
            <button className="btn btn-ghost btn-block" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          </div>
        ) : (
          <div className="cta-row" style={{ marginTop: 18 }}>
            <button className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"}`} autoFocus={tone !== "danger"} disabled={blocked} onClick={() => run(onConfirm)}>{confirmLabel}</button>
            <button className="btn btn-ghost" autoFocus={tone === "danger" && !typeToConfirm} disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          </div>
        )}
      </div>
    </Overlay>
  );
}
