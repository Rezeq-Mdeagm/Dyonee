"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createStatementLink, errorText, reminderLinks, statementUrl, stopStatementLink, t, whatsappShareUrl, withStatementLink, type AccountRow, type Locale } from "@dyonee/core";
import { IconGlobe, IconSend } from "../../components/Icons";
import { ConfirmDialog } from "./ConfirmDialog";

/** The customer's private page with their balance and history: create the link, send it, or turn it off. */
export function LiveStatement({ db, locale, account, contactId, name, phone, token, onToken, canEdit, toast }: {
  db: SupabaseClient; locale: Locale; account: AccountRow; contactId: string; name: string; phone: string | null | undefined;
  token: string | null; onToken: (token: string | null) => void; canEdit: boolean; toast: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  if (!token && !canEdit) return null;

  async function create() {
    setBusy(true); setError(null);
    try { onToken(await createStatementLink(db, contactId)); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  const message = token ? withStatementLink(locale, t(locale, "live.message", { name, from: account.name }), token) : "";
  return (
    <section className="section" aria-labelledby="live-title">
      <h3 id="live-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><IconGlobe size={18} /> {t(locale, "live.title")}</h3>
      <p className="muted" style={{ margin: "6px 0 12px" }}>{t(locale, "live.help", { name })} {t(locale, "live.sees")}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {token ? (
        <div className="chips">
          <a className="btn btn-sm btn-primary" href={reminderLinks(phone, message)?.whatsapp ?? whatsappShareUrl(message)} target="_blank" rel="noreferrer"><IconSend size={16} /> {t(locale, "reminder.whatsapp")}</a>
          <button type="button" className="btn btn-sm btn-soft" onClick={() => navigator.clipboard.writeText(statementUrl(locale, token)).then(() => toast(t(locale, "live.copied")), (e) => setError(errorText(locale, e)))}>{t(locale, "live.copy")}</button>
          <a className="btn btn-sm btn-ghost" href={`/${locale}/s/${token}`} target="_blank" rel="noreferrer">{t(locale, "live.open")}</a>
          {canEdit && <button type="button" className="btn btn-sm btn-ghost" style={{ color: "var(--overdue)" }} onClick={() => setStopping(true)}>{t(locale, "live.stop")}</button>}
        </div>
      ) : <button type="button" className="btn btn-sm btn-soft" disabled={busy} onClick={create}>{t(locale, "live.create")}</button>}
      {stopping && (
        <ConfirmDialog locale={locale} title={t(locale, "live.stopQ")} body={t(locale, "live.stopBody", { name })}
          confirmLabel={t(locale, "live.stop")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setStopping(false)}
          onConfirm={async () => { await stopStatementLink(db, contactId); onToken(null); setStopping(false); toast(t(locale, "live.stopped")); }} />
      )}
    </section>
  );
}
