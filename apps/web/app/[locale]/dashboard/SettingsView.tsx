"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText, LOCALES, LOCALE_LABELS, deleteAccount, inviteFriendText, t, updateAccount, whatsappShareUrl, type AccountRow } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { ThemePicker } from "../../components/ThemeToggle";
import { IconLogout, IconSend } from "../../components/Icons";
import { ConfirmDialog } from "./ConfirmDialog";
import { PeopleSection } from "./PeopleSection";
import { ImportCustomers } from "./ImportCustomers";

export function SettingsView({ accounts, email, onAccountsChanged, onAddAccount, onSignOut, ...ctx }: AppCtx & {
  db: SupabaseClient; email: string; accounts: AccountRow[]; onAccountsChanged: () => Promise<void>; onAddAccount: () => void; onSignOut: () => void;
}) {
  const { db, locale, account, toast, canEdit } = ctx;
  const [importing, setImporting] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AccountRow | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    if (!name.trim()) return toast(t(locale, "common.nameRequired"));
    setBusy(true);
    try { await updateAccount(db, renaming, { name: name.trim() }); await onAccountsChanged(); setRenaming(null); toast(t(locale, "acct.renamed")); }
    catch (err) { toast(errorText(locale, err)); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid-2">
      <section className="card">
        <h2 style={{ fontSize: 18, marginBottom: 14 }}>{t(locale, "settings.theme")}</h2>
        <ThemePicker locale={locale} />
        <h2 style={{ fontSize: 18, marginBlock: 22 }}>{t(locale, "settings.language")}</h2>
        <div className="chips">
          {LOCALES.map((l) => <a key={l} lang={l} className="chip-btn" aria-pressed={l === locale} style={{ display: "inline-flex", alignItems: "center" }} href={`/${l}/dashboard#settings`}>{LOCALE_LABELS[l]}</a>)}
        </div>
      </section>

      <section className="card">
        <h2 style={{ fontSize: 18, marginBottom: 14 }}>{t(locale, "settings.accounts")}</h2>
        <ul className="history">
          {accounts.map((a) => renaming === a.id ? (
            <li key={a.id}>
              <form onSubmit={save} style={{ display: "flex", gap: 8, width: "100%", flexWrap: "wrap" }}>
                <input aria-label={t(locale, "settings.accountName")} required autoFocus value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
                <button className="btn btn-sm btn-primary" disabled={busy}>{t(locale, "settings.save")}</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRenaming(null)}>{t(locale, "acct.cancel")}</button>
              </form>
            </li>
          ) : (
            <li key={a.id} style={{ alignItems: "center" }}>
              <span>
                <b>{a.name}</b>{a.id === account.id && <span className="muted"> · {t(locale, "acct.current")}</span>}
                <br /><span className="muted">{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}</span>
                {a.role !== "owner" && <span className="chip" style={{ marginInlineStart: 6 }}>{t(locale, a.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}</span>}
              </span>
              {a.role === "owner" && <span style={{ display: "flex", gap: 6 }}>
                <button className="btn btn-sm btn-soft" onClick={() => { setRenaming(a.id); setName(a.name); }}>{t(locale, "acct.rename")}</button>
                <button className="btn btn-sm btn-ghost" style={{ color: "var(--overdue)" }} onClick={() => setRemoving(a)}>{t(locale, "acct.remove")}</button>
              </span>}
            </li>
          ))}
        </ul>
        <button className="btn btn-soft" style={{ marginTop: 12 }} onClick={onAddAccount}>{t(locale, "settings.addAccount")}</button>
        {removing && (
          <ConfirmDialog locale={locale} title={t(locale, "acct.removeQ", { name: removing.name })} body={t(locale, "acct.removeBody")}
            confirmLabel={t(locale, "acct.removeYes")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setRemoving(null)}
            onConfirm={async () => {
              await deleteAccount(db, removing.id);
              if (localStorage.getItem("dyonee-account") === removing.id) localStorage.removeItem("dyonee-account");
              setRemoving(null); toast(t(locale, "acct.removed")); await onAccountsChanged();
            }} />
        )}
      </section>

      <PeopleSection db={db} locale={locale} account={account} toast={toast} onLeft={onAccountsChanged} />

      {canEdit && account.kind === "shop" && (
        <section className="card">
          <h2 style={{ fontSize: 18 }}>{t(locale, "imp.title")}</h2>
          <p className="muted">{t(locale, "imp.help")}</p>
          <button className="btn btn-soft" onClick={() => setImporting(true)}>{t(locale, "imp.open")}</button>
          {importing && <ImportCustomers {...ctx} onClose={() => setImporting(false)} />}
        </section>
      )}

      <section className="card">
        <h2 style={{ fontSize: 18 }}>{t(locale, "friend.title")}</h2>
        <p className="muted">{t(locale, "friend.help")}</p>
        <a className="btn btn-soft" href={whatsappShareUrl(inviteFriendText(locale))} target="_blank" rel="noreferrer"><IconSend size={18} /> {t(locale, "friend.send")}</a>
      </section>

      <section className="card">
        <p className="muted" style={{ marginTop: 0 }}>{t(locale, "settings.signedInAs", { email })}</p>
        <button className="btn btn-danger" onClick={onSignOut}><IconLogout size={18} /> {t(locale, "auth.signOut")}</button>
      </section>
    </div>
  );
}
