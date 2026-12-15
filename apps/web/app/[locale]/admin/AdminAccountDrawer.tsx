"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminAccountContacts, adminAccountDebts, adminDeleteAccount, adminDeleteDebt, adminRenameAccount, balanceText, errorText, formatDateTime, t,
  type AdminAccountRow, type AdminContactRow, type AdminDebtRow, type Locale,
} from "@dyonee/core";
import { IconClose } from "../../components/Icons";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";
import { formatDate } from "../dashboard/DebtItem";
import { AdminPeople } from "./AdminPeople";

type Ask =
  | { kind: "debt"; debt: AdminDebtRow }
  | { kind: "account" }
  | null;

/** Everything about one account for the admin: people, invites, customers and debts, and changing them. */
export function AdminAccountDrawer({ db, locale, account, onClose, onChanged, toast }: {
  db: SupabaseClient; locale: Locale; account: AdminAccountRow; onClose: () => void; onChanged: () => Promise<void>; toast: (m: string) => void;
}) {
  const [debts, setDebts] = useState<AdminDebtRow[] | null>(null);
  const [contacts, setContacts] = useState<AdminContactRow[] | null>(null);
  const [name, setName] = useState(account.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask>(null);

  const load = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([adminAccountDebts(db, account.id), adminAccountContacts(db, account.id)]);
      setDebts(d); setContacts(c);
    } catch (e) { setError(errorText(locale, e)); }
  }, [db, account.id, locale]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !ask && !document.querySelector("[role=alertdialog]")) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, ask]);

  async function act(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); await load(); await onChanged(); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  const date = (iso: string) => formatDateTime(locale, iso);

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="acc-title" style={{ width: "min(620px, 100%)" }}>
        <div className="drawer-head">
          <div>
            <h2 id="acc-title" style={{ fontSize: 20, margin: 0 }}>{account.name}</h2>
            <div className="muted" style={{ fontSize: 13 }}>
              {t(locale, account.kind === "shop" ? "admin.kind.shop" : "admin.kind.personal")} · {t(locale, "admin.created", { date: date(account.created_at) })}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" aria-label={t(locale, "common.close")} onClick={onClose}><IconClose size={18} /></button>
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        <section className="card" style={{ marginBottom: 14 }}>
          <form onSubmit={(e) => { e.preventDefault(); act(async () => { await adminRenameAccount(db, account.id, name); toast(t(locale, "toast.saved")); }); }}
            style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label className="field" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>{t(locale, "admin.accountName")}
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button className="btn btn-soft" disabled={busy || name.trim() === "" || name.trim() === account.name}>{t(locale, "admin.rename")}</button>
          </form>
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.people")}</h3>
          <AdminPeople db={db} locale={locale} accountId={account.id} accountName={account.name} onChanged={onChanged} toast={toast} />
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.debts")}</h3>
          {!debts ? <p className="muted">{t(locale, "common.loading")}</p> : debts.length === 0 ? <p className="muted">{t(locale, "admin.noDebts")}</p> : (
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table">
                <tbody>
                  {debts.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <b>{d.contact_name}</b>{d.title && <span className="muted"> · {d.title}</span>}
                        <div className="muted" style={{ fontSize: 12 }}>
                          {t(locale, `admin.dir.${d.direction}`)} · {d.due_date ? t(locale, "debt.dueOn", { date: formatDate(locale, d.due_date) }) : t(locale, "debt.noDue")}
                        </div>
                      </td>
                      <td className="num"><b>{balanceText(locale, d.balance, d.currency)}</b></td>
                      <td><span className={`chip ${d.status === "open" ? "soon" : d.status === "paid" ? "ok" : "paid"}`}>{t(locale, `admin.status.${d.status}`)}</span></td>
                      <td><button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setAsk({ kind: "debt", debt: d })}>{t(locale, "debt.delete")}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.customers")}</h3>
          {!contacts ? <p className="muted">{t(locale, "common.loading")}</p> : contacts.length === 0 ? <p className="muted">{t(locale, "admin.noCustomers")}</p> : (
            <ul className="people">
              {contacts.map((c) => (
                <li key={c.id}>
                  <span className="who">
                    <b>{c.name}</b>
                    <br /><span className="muted" style={{ fontSize: 13 }}>
                      {[c.phone, c.email].filter(Boolean).map((v) => <span key={v}><bdi dir="ltr">{v}</bdi> · </span>)}
                      <bdi>{t(locale, "admin.customerDebts", { count: c.debts })}</bdi>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.dangerZone")}</h3>
          <button className="btn btn-danger" disabled={busy} onClick={() => setAsk({ kind: "account" })}>{t(locale, "admin.deleteAccount")}</button>
        </section>
      </aside>

      {ask?.kind === "debt" && (
        <ConfirmDialog locale={locale} title={t(locale, "admin.deleteDebtQ", { name: ask.debt.contact_name })} body={t(locale, "admin.deleteDebtBody")}
          confirmLabel={t(locale, "debt.delete")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setAsk(null)}
          onConfirm={async () => { await adminDeleteDebt(db, ask.debt.id); setAsk(null); await load(); await onChanged(); }} />
      )}
      {ask?.kind === "account" && (
        <ConfirmDialog locale={locale} title={t(locale, "admin.deleteAccountQ", { name: account.name })} body={t(locale, "admin.deleteAccountBody")}
          confirmLabel={t(locale, "admin.deleteAccount")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setAsk(null)}
          onConfirm={async () => { await adminDeleteAccount(db, account.id); setAsk(null); await onChanged(); onClose(); }} />
      )}
    </div>
  );
}
