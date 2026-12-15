"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminAccountContacts, adminAccountDebts, adminAccountPeople, adminAddMember, adminCancelInvite, adminDeleteAccount,
  adminDeleteDebt, adminRemoveMember, adminRenameAccount, adminSetMemberRole, balanceText, errorText, formatDateTime, t,
  type AdminAccountRow, type AdminContactRow, type AdminDebtRow, type AdminPerson, type Locale, type MemberRole,
} from "@dyonee/core";
import { IconClose } from "../../components/Icons";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";
import { formatDate } from "../dashboard/DebtItem";

type Ask =
  | { kind: "remove"; person: AdminPerson }
  | { kind: "debt"; debt: AdminDebtRow }
  | { kind: "account" }
  | null;

const ROLES: MemberRole[] = ["owner", "staff", "viewer"];

/** Everything about one account for the admin: people, invites, customers and debts, and changing them. */
export function AdminAccountDrawer({ db, locale, account, onClose, onChanged, toast }: {
  db: SupabaseClient; locale: Locale; account: AdminAccountRow; onClose: () => void; onChanged: () => Promise<void>; toast: (m: string) => void;
}) {
  const [people, setPeople] = useState<AdminPerson[] | null>(null);
  const [debts, setDebts] = useState<AdminDebtRow[] | null>(null);
  const [contacts, setContacts] = useState<AdminContactRow[] | null>(null);
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask>(null);

  const load = useCallback(async () => {
    try {
      const [p, d, c] = await Promise.all([
        adminAccountPeople(db, account.id), adminAccountDebts(db, account.id), adminAccountContacts(db, account.id),
      ]);
      setPeople(p); setDebts(d); setContacts(c);
    } catch (e) { setError(errorText(locale, e)); }
  }, [db, account.id, locale]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !ask) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, ask]);

  async function act(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); await load(); await onChanged(); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    await act(async () => {
      const res = await adminAddMember(db, account.id, clean, role);
      toast(t(locale, res === "added" ? "admin.added" : res === "updated" ? "admin.updatedRole" : "admin.invitedNew", { email: clean }));
      setEmail("");
    });
  }

  const roleName = (r: string) => t(locale, r === "owner" ? "share.owner" : r === "viewer" ? "share.viewer" : "share.staff");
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
          {!people ? <p className="muted">{t(locale, "common.loading")}</p> : people.length === 0 ? <p className="muted">{t(locale, "admin.noPeople")}</p> : (
            <ul className="people">
              {people.map((p) => (
                <li key={p.user_id ?? p.invite_id}>
                  <span className="avatar" aria-hidden="true" style={{ width: 34, height: 34, fontSize: 14 }}>{p.email.charAt(0).toUpperCase()}</span>
                  <span className="who">
                    <span dir="ltr">{p.email}</span>
                    <br /><span className="muted" style={{ fontSize: 13 }}>{p.invite_id ? `⏳ ${t(locale, "admin.waiting")} · ${roleName(p.role)}` : roleName(p.role)}</span>
                  </span>
                  {p.invite_id ? (
                    <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => act(() => adminCancelInvite(db, p.invite_id!))}>{t(locale, "admin.cancelInvite")}</button>
                  ) : (
                    <>
                      <select aria-label={t(locale, "share.role")} value={p.role} disabled={busy}
                        onChange={(e) => act(async () => { await adminSetMemberRole(db, account.id, p.user_id!, e.target.value as MemberRole); toast(t(locale, "toast.saved")); })}>
                        {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                      </select>
                      <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setAsk({ kind: "remove", person: p })}>{t(locale, "admin.remove")}</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={add}>
            <h4 style={{ fontSize: 14, margin: "8px 0 4px" }}>{t(locale, "admin.addPerson")}</h4>
            <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>{t(locale, "admin.addHelp")}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input className="input" type="email" dir="ltr" required placeholder={t(locale, "share.email")} aria-label={t(locale, "share.email")}
                value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
              <select className="input" aria-label={t(locale, "share.role")} value={role} onChange={(e) => setRole(e.target.value as MemberRole)} style={{ width: "auto" }}>
                {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
              </select>
              <button className="btn btn-primary" disabled={busy || email.trim() === ""}>{t(locale, "admin.add")}</button>
            </div>
          </form>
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

      {ask?.kind === "remove" && (
        <ConfirmDialog locale={locale} title={t(locale, "admin.removeQ", { email: ask.person.email, name: account.name })} body={t(locale, "admin.removeBody")}
          confirmLabel={t(locale, "admin.remove")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setAsk(null)}
          onConfirm={async () => { await adminRemoveMember(db, account.id, ask.person.user_id!); setAsk(null); await load(); await onChanged(); }} />
      )}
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
