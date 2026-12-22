"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signOut, t, type Locale } from "@dyonee/core";
import { clearCache } from "../../../lib/cache";
import { IconLogout } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";

/** Asks before signing out, and shows which email is signed in. */
export function SignOutDialog({ db, locale, email, onClose }: { db: SupabaseClient; locale: Locale; email: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);

  return (
    <Overlay onClose={onClose} locked={busy}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="signout-title" aria-describedby="signout-desc" tabIndex={-1}>
        <span className="avatar" aria-hidden="true" style={{ margin: "0 auto", width: 56, height: 56, background: "var(--overdue-bg)", color: "var(--overdue)" }}><IconLogout /></span>
        <h2 id="signout-title" style={{ marginTop: 14 }}>{t(locale, "auth.signOut")}</h2>
        <p id="signout-desc">{t(locale, "auth.signOutConfirm")}</p>
        <p className="muted">{t(locale, "settings.signedInAs", { email })}</p>
        <div className="cta-row" style={{ marginTop: 18 }}>
          <button className="btn btn-danger" autoFocus disabled={busy} onClick={async () => { setBusy(true); clearCache(); await signOut(db); }}>
            <IconLogout size={18} /> {t(locale, "auth.signOut")}
          </button>
          <button className="btn btn-ghost" disabled={busy} onClick={onClose}>{t(locale, "debt.cancel")}</button>
        </div>
      </div>
    </Overlay>
  );
}
