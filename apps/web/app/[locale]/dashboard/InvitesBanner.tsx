"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IconMail } from "../../components/Icons";
import { errorText, myInvites, respondInvite, t, type Locale, type MyInvite } from "@dyonee/core";

/** Invites waiting for me: Accept to start working in that account, or Decline. */
export function InvitesBanner({ db, locale, onJoined, toast }: { db: SupabaseClient; locale: Locale; onJoined: (accountId: string) => Promise<void>; toast?: (m: string) => void }) {
  const [invites, setInvites] = useState<MyInvite[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { myInvites(db).then(setInvites).catch(() => null); }, [db]);
  if (!invites.length) return null;

  async function answer(inv: MyInvite, accept: boolean) {
    setBusy(inv.id); setError(null);
    try {
      const id = await respondInvite(db, inv.id, accept);
      setInvites((list) => list.filter((x) => x.id !== inv.id));
      toast?.(t(locale, accept ? "inv.joined" : "inv.declined", { account: inv.account_name }));
      if (accept && id) await onJoined(id);
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  return (
    <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
      {invites.map((inv) => (
        <div key={inv.id} className="invite-card" role="status">
          <span className="avatar" aria-hidden="true" style={{ width: 46, height: 46 }}><IconMail /></span>
          <div style={{ flex: 1, minWidth: 180 }}>
            <b>{inv.invited_by ? t(locale, "inv.title", { who: `\u2068${inv.invited_by}\u2069`, account: inv.account_name }) : t(locale, "inv.titleNoName", { account: inv.account_name })}</b>
            <div className="muted" style={{ fontSize: 14 }}>{t(locale, "inv.role", { role: t(locale, inv.role === "viewer" ? "share.viewerHelp" : "share.staffHelp") })}</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary" disabled={busy === inv.id} onClick={() => answer(inv, true)}>{t(locale, "inv.accept")}</button>
            <button className="btn btn-ghost" disabled={busy === inv.id} onClick={() => answer(inv, false)}>{t(locale, "inv.decline")}</button>
          </div>
        </div>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
