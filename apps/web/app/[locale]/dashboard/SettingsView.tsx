"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LOCALES, LOCALE_LABELS, t, updateAccount, type AccountRow, type CurrencyCode } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { ThemePicker } from "../../components/ThemeToggle";
import { IconLogout } from "../../components/Icons";

const CURRENCIES: CurrencyCode[] = ["ILS", "USD", "EUR", "JOD"];

export function SettingsView({ db, locale, account, accounts, email, toast, onAccountsChanged, onAddAccount, onSignOut, admin }: AppCtx & {
  db: SupabaseClient; email: string; accounts: AccountRow[]; onAccountsChanged: () => Promise<void>; onAddAccount: () => void; onSignOut: () => void; admin?: boolean;
}) {
  const [name, setName] = useState(account.name);
  const [currency, setCurrency] = useState<CurrencyCode>(account.currency);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await updateAccount(db, account.id, { name: name.trim(), currency }); await onAccountsChanged(); toast(t(locale, "toast.saved")); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid-2">
      <section className="card">
        <h2 style={{ fontSize: 18, marginBottom: 14 }}>{t(locale, "settings.theme")}</h2>
        <ThemePicker locale={locale} />
        <h2 style={{ fontSize: 18, marginBlock: 22 }}>{t(locale, "settings.language")}</h2>
        <div className="chips">
          {LOCALES.map((l) => <a key={l} lang={l} className="chip-btn" aria-pressed={l === locale} style={{ display: "inline-flex", alignItems: "center" }} href={`/${l}/dashboard`}>{LOCALE_LABELS[l]}</a>)}
        </div>
      </section>

      <form className="card" onSubmit={save}>
        <h2 style={{ fontSize: 18, marginBottom: 14 }}>{account.name}</h2>
        <label className="field">{t(locale, "settings.accountName")}<input required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">{t(locale, "settings.currency")}
          <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <button className="btn btn-primary" disabled={busy}>{t(locale, "settings.save")}</button>
      </form>

      <section className="card">
        <h2 style={{ fontSize: 18, marginBottom: 14 }}>{t(locale, "settings.accounts")}</h2>
        <ul className="history">
          {accounts.map((a) => <li key={a.id}><span>{a.name}</span><span className="muted">{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}</span></li>)}
        </ul>
        <button className="btn btn-soft" style={{ marginTop: 12 }} onClick={onAddAccount}>{t(locale, "settings.addAccount")}</button>
      </section>

      <section className="card">
        <p className="muted" style={{ marginTop: 0 }}>{t(locale, "settings.signedInAs", { email })}</p>
        {admin && <p><a className="btn btn-soft" href={`/${locale}/admin`}>{t(locale, "admin.open")}</a></p>}
        <button className="btn btn-danger" onClick={onSignOut}><IconLogout size={18} /> {t(locale, "auth.signOut")}</button>
      </section>
    </div>
  );
}
