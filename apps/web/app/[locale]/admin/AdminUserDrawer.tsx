"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminConfirmEmail, adminRemoveMember, adminSignOutUser, adminUpdateUserEmail, adminUserAccounts, adminUserInvites, adminCancelInvite,
  errorText, formatDateTime, t, type AdminUserAccount, type AdminUserInvite, type AdminUserRow, type Locale,
} from "@dyonee/core";
import { IconClose } from "../../components/Icons";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";

/** One user for the admin: their accounts, invites waiting for them, and changes to the user. */
export function AdminUserDrawer({ db, locale, user, onClose, onChanged, onOpenAccount, onSuspend, onDelete, toast }: {
  db: SupabaseClient; locale: Locale; user: AdminUserRow; onClose: () => void; onChanged: () => Promise<void>;
  onOpenAccount: (accountId: string) => void; onSuspend: () => void; onDelete: () => void; toast: (m: string) => void;
}) {
  const [accounts, setAccounts] = useState<AdminUserAccount[] | null>(null);
  const [invites, setInvites] = useState<AdminUserInvite[] | null>(null);
  const [email, setEmail] = useState(user.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askSignOut, setAskSignOut] = useState(false);
  const [removing, setRemoving] = useState<AdminUserAccount | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, i] = await Promise.all([adminUserAccounts(db, user.id), adminUserInvites(db, user.id)]);
      setAccounts(a); setInvites(i);
    } catch (e) { setError(errorText(locale, e)); }
  }, [db, user.id, locale]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setEmail(user.email); }, [user.email]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !askSignOut && !removing) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, askSignOut, removing]);

  async function act(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); await load(); await onChanged(); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  function changeEmail(e: FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    act(async () => { await adminUpdateUserEmail(db, user.id, clean); toast(t(locale, "admin.emailChanged", { email: clean })); });
  }

  const roleName = (r: string) => t(locale, r === "owner" ? "share.owner" : r === "viewer" ? "share.viewer" : "share.staff");
  const date = (iso: string | null) => (iso ? formatDateTime(locale, iso) : t(locale, "admin.never"));
  const google = user.provider !== "email";

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="user-title" style={{ width: "min(560px, 100%)" }}>
        <div className="drawer-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="user-title" dir="ltr" style={{ fontSize: 18, margin: 0, overflowWrap: "anywhere", textAlign: "start" }}>{user.email}</h2>
            <div className="muted" style={{ fontSize: 13 }}>
              {t(locale, "admin.signInWith", { provider: user.provider })} · {t(locale, "admin.col.joined")}: {date(user.created_at)} · {t(locale, "admin.col.lastSeen")}: {date(user.last_sign_in_at)}
            </div>
            <div style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span className={`chip ${user.suspended ? "overdue" : "ok"}`}>{t(locale, user.suspended ? "admin.suspended" : "admin.active")}</span>
              {!user.confirmed && <span className="chip soon">{t(locale, "admin.unconfirmed")}</span>}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" aria-label={t(locale, "common.close")} onClick={onClose}><IconClose size={18} /></button>
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        <section className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.userAccounts")}</h3>
          {!accounts ? <p className="muted">{t(locale, "common.loading")}</p> : accounts.length === 0 ? <p className="muted">{t(locale, "admin.noAccounts")}</p> : (
            <ul className="people">
              {accounts.map((a) => (
                <li key={a.id}>
                  <span className="who">
                    <b>{a.name}</b>
                    <br /><span className="muted" style={{ fontSize: 13 }}>{t(locale, a.kind === "shop" ? "admin.kind.shop" : "admin.kind.personal")} · {roleName(a.role)}</span>
                  </span>
                  <button className="btn btn-sm btn-soft" onClick={() => onOpenAccount(a.id)}>{t(locale, "admin.manage")}</button>
                  <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setRemoving(a)}>{t(locale, "admin.remove")}</button>
                </li>
              ))}
            </ul>
          )}
          {invites && invites.length > 0 && (
            <>
              <h4 style={{ fontSize: 14, margin: "12px 0 6px" }}>{t(locale, "admin.userInvites")}</h4>
              <ul className="people">
                {invites.map((i) => (
                  <li key={i.id}>
                    <span className="who"><b>{i.account_name}</b><br /><span className="muted" style={{ fontSize: 13 }}>⏳ {roleName(i.role)} · {date(i.created_at)}</span></span>
                    <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => act(() => adminCancelInvite(db, i.id))}>{t(locale, "admin.cancelInvite")}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {!user.is_admin && (
          <>
            <section className="card" style={{ marginBottom: 14 }}>
              <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.changeEmail")}</h3>
              {google ? <p className="muted" style={{ margin: 0 }}>{t(locale, "admin.googleEmailNote")}</p> : (
                <form onSubmit={changeEmail} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input className="input" type="email" dir="ltr" required aria-label={t(locale, "admin.newEmail")} value={email}
                    onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
                  <button className="btn btn-soft" disabled={busy || email.trim().toLowerCase() === user.email.toLowerCase()}>{t(locale, "debt.save")}</button>
                </form>
              )}
              <div className="cta-row" style={{ marginTop: 12, gap: 8 }}>
                {!user.confirmed && (
                  <button className="btn btn-sm btn-soft" disabled={busy} onClick={() => act(async () => { await adminConfirmEmail(db, user.id); toast(t(locale, "admin.confirmed")); })}>
                    {t(locale, "admin.confirmEmail")}
                  </button>
                )}
                <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setAskSignOut(true)}>{t(locale, "admin.signOutAll")}</button>
              </div>
            </section>

            <section className="card">
              <h3 style={{ fontSize: 16, marginTop: 0 }}>{t(locale, "admin.dangerZone")}</h3>
              <div className="cta-row" style={{ gap: 8 }}>
                <button className="btn btn-ghost" onClick={onSuspend}>{t(locale, user.suspended ? "admin.unsuspend" : "admin.suspend")}</button>
                <button className="btn btn-danger" onClick={onDelete}>{t(locale, "admin.delete")}</button>
              </div>
            </section>
          </>
        )}
      </aside>

      {askSignOut && (
        <ConfirmDialog locale={locale} tone="primary" title={t(locale, "admin.signOutAllQ", { email: user.email })} body={t(locale, "admin.signOutAllBody")}
          confirmLabel={t(locale, "admin.signOutAll")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setAskSignOut(false)}
          onConfirm={async () => { await adminSignOutUser(db, user.id); setAskSignOut(false); toast(t(locale, "admin.signedOut")); }} />
      )}
      {removing && (
        <ConfirmDialog locale={locale} title={t(locale, "admin.removeQ", { email: user.email, name: removing.name })} body={t(locale, "admin.removeBody")}
          confirmLabel={t(locale, "admin.remove")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setRemoving(null)}
          onConfirm={async () => { await adminRemoveMember(db, removing.id, user.id); setRemoving(null); await load(); await onChanged(); }} />
      )}
    </div>
  );
}
