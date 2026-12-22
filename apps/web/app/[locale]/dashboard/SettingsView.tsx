"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText, LOCALES, LOCALE_LABELS, deleteAccount, inviteFriendText, t, updateAccount, whatsappShareUrl, type AccountRow } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { ThemePicker } from "../../components/ThemeToggle";
import { IconHistory, IconLogout, IconSend, IconTrash } from "../../components/Icons";
import { ActivityPanel } from "./ActivityPanel";
import { ConfirmDialog } from "./ConfirmDialog";
import { ImportCustomers } from "./ImportCustomers";
import { PeopleSection } from "./PeopleSection";
import { TrashPanel } from "./TrashPanel";

export function SettingsView(props: AppCtx & {
  db: SupabaseClient; email: string; accounts: AccountRow[]; onAccountsChanged: () => Promise<void>; onAddAccount: () => void; onSignOut: () => void;
}) {
  const { db, locale, account, accounts, email, toast, canEdit, onAccountsChanged, onAddAccount, onSignOut } = props;
  const [panel, setPanel] = useState<"activity" | "trash" | null>(null);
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
    <div className="settings-grid">
      <section className="card">
        <h2>{t(locale, "act.title")}</h2>
        <p className="muted">{t(locale, "act.help")}</p>
        <button className="btn btn-soft" onClick={() => setPanel("activity")}><IconHistory size={18} /> {t(locale, "act.open")}</button>
        <h2 style={{ marginTop: 26 }}>{t(locale, "trash.title")}</h2>
        <p className="muted">{t(locale, "trash.help")}</p>
        <button className="btn btn-ghost" onClick={() => setPanel("trash")}><IconTrash size={18} /> {t(locale, "trash.open")}</button>
      </section>
      {panel === "activity" && <ActivityPanel {...props} onClose={() => setPanel(null)} />}
      {panel === "trash" && <TrashPanel {...props} onClose={() => setPanel(null)} />}

      <PeopleSection db={db} locale={locale} account={account} toast={toast} onLeft={onAccountsChanged} />

      <section className="card">
        <h2>{t(locale, "settings.theme")}</h2>
        <ThemePicker locale={locale} />
        <h2 style={{ marginTop: 26 }}>{t(locale, "settings.language")}</h2>
        <div className="chips">
          {LOCALES.map((l) => <a key={l} lang={l} className="chip-btn" aria-current={l === locale ? "true" : undefined} style={{ display: "inline-flex", alignItems: "center" }} href={`/${l}/dashboard#settings`}>{LOCALE_LABELS[l]}</a>)}
        </div>
      </section>

      <section className="card">
        <h2>{t(locale, "settings.accounts")}</h2>
        <ul className="history">
          {accounts.map((a) => renaming === a.id ? (
            <li key={a.id}>
              <form onSubmit={save} style={{ display: "flex", gap: 8, width: "100%", flexWrap: "wrap" }}>
                <input aria-label={t(locale, "settings.accountName")} required autoFocus dir="auto" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 140 }} className="input" />
                <button className="btn btn-sm btn-primary" disabled={busy}>{t(locale, "settings.save")}</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRenaming(null)}>{t(locale, "acct.cancel")}</button>
              </form>
            </li>
          ) : (
            <li key={a.id} style={{ alignItems: "center" }}>
              <span>
                <b><bdi>{a.name}</bdi></b>{a.id === account.id && <span className="muted"> · {t(locale, "acct.current")}</span>}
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
          <ConfirmDialog locale={locale} title={t(locale, "acct.removeQ", { name: removing.name })} body={t(locale, "acct.removeBody")} typeToConfirm={removing.name}
            confirmLabel={t(locale, "acct.removeYes")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setRemoving(null)}
            onConfirm={async () => {
              await deleteAccount(db, removing.id);
              if (localStorage.getItem("dyonee-account") === removing.id) localStorage.removeItem("dyonee-account");
              setRemoving(null); toast(t(locale, "acct.removed")); await onAccountsChanged();
            }} />
        )}
      </section>

      {canEdit && account.kind === "shop" && (
        <section className="card">
          <h2>{t(locale, "imp.title")}</h2>
          <p className="muted">{t(locale, "imp.help")}</p>
          <button className="btn btn-soft" onClick={() => setImporting(true)}>{t(locale, "imp.open")}</button>
          {importing && <ImportCustomers {...props} onClose={() => setImporting(false)} />}
        </section>
      )}

      <section className="card">
        <h2>{t(locale, "friend.title")}</h2>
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
