"use client";

import { useEffect, useRef, useState } from "react";
import { t, type AccountRow, type Locale } from "@dyonee/core";
import { IconPlus } from "../../components/Icons";

/** A clear "Account: My shop ▾" button with a menu to switch accounts or add one. */
export function AccountSwitcher({ locale, accounts, current, onPick, onAdd }: {
  locale: Locale; accounts: AccountRow[]; current: AccountRow; onPick: (id: string) => void; onAdd: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const kind = (a: AccountRow) => t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal");

  return (
    <div className="acct-switch" ref={box}>
      <button type="button" className="acct-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        title={t(locale, "acct.switch")}>
        <span className="avatar acct-avatar" aria-hidden="true">{current.name.trim().charAt(0).toUpperCase()}</span>
        <span className="acct-text">
          <span className="acct-label">{t(locale, "acct.label")}</span>
          <b dir="auto">{current.name}</b>
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="acct-menu" role="menu" aria-label={t(locale, "acct.switch")}>
          <div className="acct-menu-title">{t(locale, "acct.switch")}</div>
          {accounts.map((a) => (
            <button key={a.id} role="menuitemradio" aria-checked={a.id === current.id} className="acct-item"
              onClick={() => { setOpen(false); if (a.id !== current.id) onPick(a.id); }}>
              <span className="avatar acct-avatar" aria-hidden="true">{a.name.trim().charAt(0).toUpperCase()}</span>
              <span style={{ flex: 1, minWidth: 0 }}><b className="ins-name"><bdi>{a.name}</bdi></b><span className="muted" style={{ fontSize: 13 }}>{kind(a)}</span></span>
              {a.id === current.id && <span aria-hidden="true" style={{ color: "var(--primary)", fontWeight: 700 }}>✓</span>}
            </button>
          ))}
          <button role="menuitem" className="acct-item acct-add" onClick={() => { setOpen(false); onAdd(); }}><IconPlus size={18} /> {t(locale, "settings.addAccount")}</button>
        </div>
      )}
    </div>
  );
}
