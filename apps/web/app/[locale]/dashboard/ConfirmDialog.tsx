"use client";

import { useEffect, useState } from "react";

/** A centered "are you sure?" box for steps that can't be undone. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, onConfirm, onCancel }: {
  title: string; body: string; confirmLabel: string; cancelLabel: string; onConfirm: () => Promise<void>; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="overlay center" style={{ zIndex: 60 }} onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
        <span className="avatar" aria-hidden="true" style={{ margin: "0 auto", width: 56, height: 56, background: "var(--overdue-bg)", color: "var(--overdue)", fontSize: 26 }}>!</span>
        <h2 id="confirm-title" style={{ marginTop: 14 }}>{title}</h2>
        <p id="confirm-desc">{body}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="cta-row" style={{ marginTop: 18 }}>
          <button className="btn btn-danger" disabled={busy} onClick={async () => {
            setBusy(true); setError(null);
            try { await onConfirm(); } catch (e) { setError((e as Error).message); setBusy(false); }
          }}>{confirmLabel}</button>
          <button className="btn btn-ghost" autoFocus disabled={busy} onClick={onCancel}>{cancelLabel}</button>
        </div>
      </div>
    </div>
  );
}
