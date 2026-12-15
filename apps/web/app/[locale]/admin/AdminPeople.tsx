"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminAccountPeople, adminAddMember, adminCancelInvite, adminRemoveMember, adminSetMemberRole, errorText, t,
  type AdminPerson, type Locale, type MemberRole,
} from "@dyonee/core";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";

const ROLES: MemberRole[] = ["owner", "staff", "viewer"];

/** Members and waiting invites of one account, with change role, remove, cancel invite and add a person. */
export function AdminPeople({ db, locale, accountId, accountName, onChanged, toast, highlight }: {
  db: SupabaseClient; locale: Locale; accountId: string; accountName: string; onChanged: () => Promise<void>; toast: (m: string) => void;
  /** user to mark with "(this user)" */
  highlight?: string;
}) {
  const [people, setPeople] = useState<AdminPerson[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AdminPerson | null>(null);

  const load = useCallback(async () => {
    try { setPeople(await adminAccountPeople(db, accountId)); } catch (e) { setError(errorText(locale, e)); }
  }, [db, accountId, locale]);
  useEffect(() => { load(); }, [load]);

  async function act(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); await load(); await onChanged(); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    act(async () => {
      const res = await adminAddMember(db, accountId, clean, role);
      toast(t(locale, res === "added" ? "admin.added" : res === "updated" ? "admin.updatedRole" : "admin.invitedNew", { email: clean }));
      setEmail("");
    });
  }

  const roleName = (r: string) => t(locale, r === "owner" ? "share.owner" : r === "viewer" ? "share.viewer" : "share.staff");

  return (
    <div>
      {error && <p className="error" role="alert">{error}</p>}
      {!people ? <p className="muted">{t(locale, "common.loading")}</p> : people.length === 0 ? <p className="muted">{t(locale, "admin.noPeople")}</p> : (
        <ul className="people">
          {people.map((p) => (
            <li key={p.user_id ?? p.invite_id}>
              <span className="avatar" aria-hidden="true" style={{ width: 34, height: 34, fontSize: 14 }}>{p.email.charAt(0).toUpperCase()}</span>
              <span className="who">
                <bdi dir="ltr">{p.email}</bdi>{highlight && p.user_id === highlight && <span className="muted"> ({t(locale, "admin.thisUser")})</span>}
                <br /><span className="muted" style={{ fontSize: 13 }}>{p.invite_id ? `⏳ ${t(locale, "admin.waiting")} · ${roleName(p.role)}` : roleName(p.role)}</span>
              </span>
              {p.invite_id ? (
                <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => act(() => adminCancelInvite(db, p.invite_id!))}>{t(locale, "admin.cancelInvite")}</button>
              ) : (
                <>
                  <select aria-label={t(locale, "share.role")} value={p.role} disabled={busy}
                    onChange={(e) => act(async () => { await adminSetMemberRole(db, accountId, p.user_id!, e.target.value as MemberRole); toast(t(locale, "toast.saved")); })}>
                    {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                  </select>
                  <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => setRemoving(p)}>{t(locale, "admin.remove")}</button>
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
            value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          <select className="input" aria-label={t(locale, "share.role")} value={role} onChange={(e) => setRole(e.target.value as MemberRole)} style={{ width: "auto" }}>
            {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
          </select>
          <button className="btn btn-primary" disabled={busy || email.trim() === ""}>{t(locale, "admin.add")}</button>
        </div>
      </form>

      {removing && (
        <ConfirmDialog locale={locale} title={t(locale, "admin.removeQ", { email: removing.email, name: accountName })} body={t(locale, "admin.removeBody")}
          confirmLabel={t(locale, "admin.remove")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setRemoving(null)}
          onConfirm={async () => { await adminRemoveMember(db, accountId, removing.user_id!); setRemoving(null); await load(); await onChanged(); }} />
      )}
    </div>
  );
}
