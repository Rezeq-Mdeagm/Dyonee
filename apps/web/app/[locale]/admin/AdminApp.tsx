"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminDeleteUser, adminListAccounts, adminListUsers, adminSetSuspended, appName, errorText, formatDateTime, isAdmin, t,
  type AdminAccountRow, type AdminUserRow, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { IconLogout, IconSearch, Logo } from "../../components/Icons";
import { SignOutDialog } from "../dashboard/SignOutDialog";
import { ThemeToggle } from "../../components/ThemeToggle";
import { LanguageSelect } from "../../components/LanguageSelect";
import { AdminAccountDrawer } from "./AdminAccountDrawer";
import { AdminUserDrawer } from "./AdminUserDrawer";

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
  const [pending, setPendingRaw] = useState<Pending>(null);
  const setPending = useCallback((p: Pending) => { setError(null); setPendingRaw(p); }, []);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"users" | "accounts">("users");
  const [accounts, setAccounts] = useState<AdminAccountRow[] | null>(null);
  const [aq, setAq] = useState("");
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [openAccount, setOpenAccount] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 3500);
  }, []);

  const load = useCallback(async () => {
    if (!supabase) return;
    try {
      const [u, a] = await Promise.all([adminListUsers(supabase), adminListAccounts(supabase)]);
      setUsers(u); setAccounts(a);
    }
    catch (e) { setError(errorText(locale, e)); }
  }, [locale]);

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
  const shownAccounts = useMemo(() => {
    const needle = aq.trim().toLowerCase();
    return (accounts ?? []).filter((a) => a.name.toLowerCase().includes(needle) || a.owner_emails.toLowerCase().includes(needle));
  }, [accounts, aq]);
  const totals = useMemo(() => ({
    users: users?.length ?? 0,
    accounts: accounts?.length ?? 0,
    // per account, not per user: a shared account would otherwise count once for each member
    customers: (accounts ?? []).reduce((s, a) => s + a.customers, 0),
    open: (accounts ?? []).reduce((s, a) => s + a.open_debts, 0),
  }), [users, accounts]);

  async function confirm() {
    if (!supabase || !pending) return;
    setBusy(true); setError(null);
    try {
      if (pending.kind === "delete") await adminDeleteUser(supabase, pending.user.id);
      else await adminSetSuspended(supabase, pending.user.id, pending.kind === "suspend");
      if (pending.kind === "delete") setOpenUser(null);
      setPending(null); setTyped("");
      await load();
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  if (!supabase) return <div className="shell"><p className="error">{t(locale, "setup.missing")}</p></div>;
  if (!allowed) return <div className="shell"><p className="muted">{t(locale, "common.loading")}</p></div>;

  const openUserRow = openUser ? users?.find((u) => u.id === openUser) ?? null : null;
  const openAccountRow = openAccount ? accounts?.find((a) => a.id === openAccount) ?? null : null;
  const date = (iso: string | null) => (iso ? formatDateTime(locale, iso) : t(locale, "admin.never"));
  const day = (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

  return (
    <div className="shell" style={{ paddingBlock: 24 }}>
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="logo" aria-label={appName(locale)}><Logo /></span>
          <h1>{t(locale, "admin.title")}</h1>
        </div>
        <div className="topbar-actions">
          <LanguageSelect locale={locale} />
          <ThemeToggle locale={locale} />
          <button className="btn btn-ghost" onClick={() => setSigningOut(true)}><IconLogout size={18} /> {t(locale, "auth.signOut")}</button>
        </div>
      </div>

      <div className="kpis" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 16 }}>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statUsers")}</div><div className="kpi-value num">{totals.users}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statAccounts")}</div><div className="kpi-value num">{totals.accounts}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statCustomers")}</div><div className="kpi-value num">{totals.customers}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "admin.statDebts")}</div><div className="kpi-value num">{totals.open}</div></div>
      </div>

      <div className="tabs" role="tablist" style={{ maxWidth: 460 }}>
        <button role="tab" aria-selected={tab === "users"} onClick={() => setTab("users")}>{t(locale, "admin.tabUsers")}</button>
        <button role="tab" aria-selected={tab === "accounts"} onClick={() => setTab("accounts")}>{t(locale, "admin.tabAccounts")}</button>
      </div>

      {tab === "users" && <section className="card">
        <div className="page-head" style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 18 }}>{t(locale, "admin.users")}</h2>
          <label className="search" style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 240 }}>
            <IconSearch size={18} />
            <input type="search" dir="ltr" placeholder={t(locale, "admin.search")} aria-label={t(locale, "admin.search")} value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          </label>
        </div>
        {error && !pending && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
        {!users ? <p className="muted">{t(locale, "common.loading")}</p> : (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t(locale, "admin.col.user")}</th>
                  <th>{t(locale, "admin.col.joined")}</th>
                  <th>{t(locale, "admin.col.lastSeen")}</th>
                  <th className="num">{t(locale, "admin.col.accounts")}</th>
                  <th className="num">{t(locale, "admin.col.customers")}</th>
                  <th className="num">{t(locale, "admin.col.debts")}</th>
                  <th>{t(locale, "admin.col.status")}</th>
                  <th><span className="sr-only">{t(locale, "admin.delete")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id}>
                    <td><b dir="ltr">{u.email}</b><div className="muted" style={{ fontSize: 12 }}>{u.provider}{u.email.toLowerCase() === email.toLowerCase() ? ` · ${t(locale, "admin.you")}` : ""}</div></td>
                    <td className="nowrap">{day(u.created_at)}</td>
                    <td className="nowrap">{date(u.last_sign_in_at)}</td>
                    <td className="num">{u.accounts}</td>
                    <td className="num">{u.customers}</td>
                    <td className="num">{u.debts} ({u.open_debts})</td>
                    <td>
                      <span className={`chip ${u.suspended ? "overdue" : "ok"}`}>{t(locale, u.suspended ? "admin.suspended" : "admin.active")}</span>
                      {!u.confirmed && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{t(locale, "admin.unconfirmed")}</div>}
                    </td>
                    <td>
                      <div className="cta-row" style={{ gap: 6, flexWrap: "nowrap" }}>
                        <button className="btn btn-sm btn-soft" onClick={() => setOpenUser(u.id)}>{t(locale, "admin.manage")}</button>
                      {!u.is_admin && (
                        <>
                          <button className="btn btn-sm btn-ghost" onClick={() => setPending({ kind: u.suspended ? "unsuspend" : "suspend", user: u })}>
                            {t(locale, u.suspended ? "admin.unsuspend" : "admin.suspend")}
                          </button>
                          <button className="btn btn-sm btn-danger" onClick={() => { setTyped(""); setPending({ kind: "delete", user: u }); }}>{t(locale, "admin.delete")}</button>
                        </>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {tab === "accounts" && <section className="card">
        <div className="page-head" style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 18 }}>{t(locale, "admin.tabAccounts")}</h2>
          <label className="search" style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 240 }}>
            <IconSearch size={18} />
            <input type="search" placeholder={t(locale, "admin.searchAccounts")} aria-label={t(locale, "admin.searchAccounts")} value={aq} onChange={(e) => setAq(e.target.value)} style={{ flex: 1 }} />
          </label>
        </div>
        {error && !pending && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
        {!accounts ? <p className="muted">{t(locale, "common.loading")}</p> : (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t(locale, "admin.col.account")}</th>
                  <th>{t(locale, "admin.col.owner")}</th>
                  <th className="num">{t(locale, "admin.col.members")}</th>
                  <th className="num">{t(locale, "admin.col.invites")}</th>
                  <th className="num">{t(locale, "admin.col.customers")}</th>
                  <th className="num">{t(locale, "admin.col.debts")}</th>
                  <th><span className="sr-only">{t(locale, "admin.manage")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shownAccounts.map((a) => (
                  <tr key={a.id}>
                    <td><b>{a.name}</b><div className="muted" style={{ fontSize: 12 }}>{t(locale, a.kind === "shop" ? "admin.kind.shop" : "admin.kind.personal")} · {date(a.created_at)}</div></td>
                    <td><span dir="ltr">{a.owner_emails || "—"}</span></td>
                    <td className="num">{a.members}</td>
                    <td className="num">{a.invites}</td>
                    <td className="num">{a.customers}</td>
                    <td className="num">{a.debts} ({a.open_debts})</td>
                    <td><button className="btn btn-sm btn-soft" onClick={() => setOpenAccount(a.id)}>{t(locale, "admin.manage")}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {openUserRow && (
        <AdminUserDrawer db={supabase} locale={locale} user={openUserRow} toast={toast} onClose={() => setOpenUser(null)} onChanged={load}
          onOpenAccount={(id) => { setOpenUser(null); setOpenAccount(id); }}
          onSuspend={() => setPending({ kind: openUserRow.suspended ? "unsuspend" : "suspend", user: openUserRow })}
          onDelete={() => { setTyped(""); setPending({ kind: "delete", user: openUserRow }); }} />
      )}
      {openAccountRow && (
        <AdminAccountDrawer key={openAccountRow.id} db={supabase} locale={locale} account={openAccountRow} toast={toast} onClose={() => setOpenAccount(null)} onChanged={load} />
      )}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}

      {signingOut && <SignOutDialog db={supabase} locale={locale} email={email} onClose={() => setSigningOut(false)} />}
      {pending && (
        <div className="overlay center" style={{ zIndex: 60 }} onClick={(e) => { if (e.target === e.currentTarget) setPending(null); }}>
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
