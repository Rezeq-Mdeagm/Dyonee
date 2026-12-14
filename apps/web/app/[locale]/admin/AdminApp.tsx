"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminDeleteUser, adminListUsers, adminSetSuspended, appName, isAdmin, t, type AdminUserRow, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { IconLogout, IconSearch, Logo } from "../../components/Icons";
import { SignOutDialog } from "../dashboard/SignOutDialog";
import { ThemeToggle } from "../../components/ThemeToggle";
import { formatDate } from "../dashboard/DebtItem";

type Pending = { kind: "suspend" | "unsuspend" | "delete"; user: AdminUserRow } | null;

/**
 * Owner-only page to see and manage every user. The database refuses these calls for anyone
 * who is not in the admins table, so hiding the page is only for looks, not for safety.
 */
export function AdminApp({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [email, setEmail] = useState("");
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<Pending>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    try { setUsers(await adminListUsers(supabase)); }
    catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    db.auth.getSession().then(async ({ data }) => {
      if (!data.session) { router.replace(`/${locale}/auth`); return; }
      setEmail(data.session.user.email ?? "");
      const ok = await isAdmin(db);
      // Anyone else is sent to their own dashboard, without any hint that this page exists.
      if (!ok) { router.replace(`/${locale}/dashboard`); return; }
      setAllowed(true);
      load();
    });
    const { data } = db.auth.onAuthStateChange((_e, s) => { if (!s) router.replace(`/${locale}/auth`); });
    return () => data.subscription.unsubscribe();
  }, [router, locale, load]);

  const shown = useMemo(() => (users ?? []).filter((u) => u.email.toLowerCase().includes(q.trim().toLowerCase())), [users, q]);
  const totals = useMemo(() => ({
    users: users?.length ?? 0,
    customers: (users ?? []).reduce((s, u) => s + u.customers, 0),
    open: (users ?? []).reduce((s, u) => s + u.open_debts, 0),
  }), [users]);

  async function confirm() {
    if (!supabase || !pending) return;
    setBusy(true); setError(null);
    try {
      if (pending.kind === "delete") await adminDeleteUser(supabase, pending.user.id);
      else await adminSetSuspended(supabase, pending.user.id, pending.kind === "suspend");
      setPending(null); setTyped("");
      await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  if (!supabase) return <div className="shell"><p className="error">{t(locale, "setup.missing")}</p></div>;
  if (!allowed) return <div className="shell"><p className="muted">{t(locale, "common.loading")}</p></div>;

  const date = (iso: string | null) => (iso ? `${formatDate(locale, iso)} ${iso.slice(0, 4)}` : t(locale, "admin.never"));

  return (
    <div className="shell" style={{ paddingBlock: 24 }}>
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="logo" aria-label={appName(locale)}><Logo /></span>
          <h1>{t(locale, "admin.title")}</h1>
        </div>
        <div className="topbar-actions">
          <ThemeToggle locale={locale} />
          <button className="btn btn-ghost" onClick={() => setSigningOut(true)}><IconLogout size={18} /> {t(locale, "auth.signOut")}</button>
        </div>
      </div>

      <div className="kpis" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 16 }}>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statUsers")}</div><div className="kpi-value num">{totals.users}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statCustomers")}</div><div className="kpi-value num">{totals.customers}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statDebts")}</div><div className="kpi-value num">{totals.open}</div></div>
      </div>

      <section className="card">
        <div className="page-head" style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 18 }}>{t(locale, "admin.users")}</h2>
          <label className="search" style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 240 }}>
            <IconSearch size={18} />
            <input type="search" dir="ltr" placeholder={t(locale, "admin.search")} aria-label={t(locale, "admin.search")} value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          </label>
        </div>
        {error && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
        {!users ? <p className="muted">{t(locale, "common.loading")}</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t(locale, "admin.col.user")}</th>
                  <th>{t(locale, "admin.col.joined")}</th>
                  <th>{t(locale, "admin.col.lastSeen")}</th>
                  <th className="num">{t(locale, "admin.col.customers")}</th>
                  <th className="num">{t(locale, "admin.col.debts")}</th>
                  <th>{t(locale, "admin.col.status")}</th>
                  <th><span className="sr-only">{t(locale, "admin.delete")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id}>
                    <td><b dir="ltr">{u.email}</b><div className="muted" style={{ fontSize: 12 }}>{u.provider}{u.is_admin ? ` · ${t(locale, "admin.you")}` : ""}</div></td>
                    <td>{date(u.created_at)}</td>
                    <td>{date(u.last_sign_in_at)}</td>
                    <td className="num">{u.customers}</td>
                    <td className="num">{u.debts} ({u.open_debts})</td>
                    <td>
                      <span className={`chip ${u.suspended ? "overdue" : "ok"}`}>{t(locale, u.suspended ? "admin.suspended" : "admin.active")}</span>
                      {!u.confirmed && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{t(locale, "admin.unconfirmed")}</div>}
                    </td>
                    <td>
                      {!u.is_admin && (
                        <div className="cta-row" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <button className="btn btn-sm btn-ghost" onClick={() => setPending({ kind: u.suspended ? "unsuspend" : "suspend", user: u })}>
                            {t(locale, u.suspended ? "admin.unsuspend" : "admin.suspend")}
                          </button>
                          <button className="btn btn-sm btn-danger" onClick={() => { setTyped(""); setPending({ kind: "delete", user: u }); }}>{t(locale, "admin.delete")}</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {signingOut && <SignOutDialog db={supabase} locale={locale} email={email} onClose={() => setSigningOut(false)} />}
      {pending && (
        <div className="overlay center" onClick={(e) => { if (e.target === e.currentTarget) setPending(null); }}>
          <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="admin-q">
            <h2 style={{ fontSize: 20 }}>{t(locale, `admin.${pending.kind}`)}</h2>
            <p id="admin-q">{t(locale, `admin.${pending.kind}Confirm`, { email: pending.user.email })}</p>
            {pending.kind === "delete" && (
              <label className="field" style={{ textAlign: "start" }}>{t(locale, "admin.deleteType")}
                <input dir="ltr" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
              </label>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="cta-row" style={{ marginTop: 16 }}>
              <button className={`btn ${pending.kind === "unsuspend" ? "btn-primary" : "btn-danger"}`} disabled={busy || (pending.kind === "delete" && typed.trim() !== "DELETE")} onClick={confirm}>
                {t(locale, pending.kind === "delete" ? "admin.delete" : pending.kind === "suspend" ? "admin.suspend" : "admin.unsuspend")}
              </button>
              <button className="btn btn-ghost" onClick={() => setPending(null)}>{t(locale, "debt.cancel")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
