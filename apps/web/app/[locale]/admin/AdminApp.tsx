"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminDeleteUser, adminListAccounts, adminListUsers, adminSetSuspended, avatarTone, dateFormat, errorText, isAdmin, t,
  type AdminAccountRow, type AdminUserRow, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { IconLogout, IconSearch, Logo } from "../../components/Icons";
import { SignOutDialog } from "../dashboard/SignOutDialog";
import { ThemeToggle } from "../../components/ThemeToggle";
import { LanguageSelect } from "../../components/LanguageSelect";
import { ListSkeleton } from "../dashboard/Skeleton";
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
  if (!allowed) return <div className="shell"><p className="sr-only" role="status">{t(locale, "common.loading")}</p><ListSkeleton hero /></div>;

  const openUserRow = openUser ? users?.find((u) => u.id === openUser) ?? null : null;
  const openAccountRow = openAccount ? accounts?.find((a) => a.id === openAccount) ?? null : null;
  // The exact time is in Manage; the day is enough to scan the list.
  const day = (iso: string | null) => (iso ? dateFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)) : t(locale, "admin.never"));

  return (
    <div className="shell" style={{ paddingBlock: 24 }}>
      <header className="app-head admin">
        <div className="logo"><Logo /><h1>{t(locale, "admin.title")}</h1></div>
        <div className="app-tools">
          <LanguageSelect locale={locale} />
          <ThemeToggle locale={locale} />
          <button className="btn btn-ghost" aria-label={t(locale, "auth.signOut")} onClick={() => setSigningOut(true)}><IconLogout size={18} /> <span className="wide-only">{t(locale, "auth.signOut")}</span></button>
        </div>
      </header>

      <dl className="figures">
        {([["admin.statUsers", totals.users], ["admin.statAccounts", totals.accounts], ["admin.statCustomers", totals.customers], ["admin.statDebts", totals.open]] as const).map(([k, v]) => (
          <div key={k}><dt>{t(locale, k)}</dt><dd className="num">{users ? v.toLocaleString("en") : "–"}</dd></div>
        ))}
      </dl>

      <div className="tabs" role="tablist" style={{ maxWidth: 420 }}>
        <button role="tab" aria-selected={tab === "users"} onClick={() => setTab("users")}>{t(locale, "admin.tabUsers")}</button>
        <button role="tab" aria-selected={tab === "accounts"} onClick={() => setTab("accounts")}>{t(locale, "admin.tabAccounts")}</button>
      </div>

      {tab === "users" && <section className="card with-list">
        <div className="page-head tight">
          <h2>{t(locale, "admin.users")}</h2>
          <label className="search-box">
            <IconSearch size={18} />
            <input type="search" dir="ltr" placeholder={t(locale, "admin.search")} aria-label={t(locale, "admin.search")} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && !pending && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
        {!users ? <ListSkeleton /> : (
          <div className="table-wrap">
            <table className="admin-table stack">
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
                    <td className="lead"><span className={`avatar tone-${avatarTone(u.email)}`} aria-hidden="true">{u.email.charAt(0).toUpperCase()}</span><span><b dir="ltr">{u.email}</b><span className="muted">{u.provider}{u.email.toLowerCase() === email.toLowerCase() ? ` · ${t(locale, "admin.you")}` : ""}</span></span></td>
                    <td data-label={t(locale, "admin.col.joined")}>{day(u.created_at)}</td>
                    <td data-label={t(locale, "admin.col.lastSeen")}>{day(u.last_sign_in_at)}</td>
                    <td data-label={t(locale, "admin.col.accounts")} className="num">{u.accounts}</td>
                    <td data-label={t(locale, "admin.col.customers")} className="num">{u.customers}</td>
                    <td data-label={t(locale, "admin.col.debts")} className="num">{u.debts} ({u.open_debts})</td>
                    <td data-label={t(locale, "admin.col.status")}>
                      <span className={`chip ${u.suspended ? "overdue" : "ok"}`}>{t(locale, u.suspended ? "admin.suspended" : "admin.active")}</span>
                      {!u.confirmed && <span className="chip soon" style={{ marginInlineStart: 6 }}>{t(locale, "admin.unconfirmed")}</span>}
                    </td>
                    {/* Suspend and Delete are inside Manage, away from an accidental tap. */}
                    <td className="act"><button className="btn btn-sm btn-soft" onClick={() => setOpenUser(u.id)}>{t(locale, "admin.manage")}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {tab === "accounts" && <section className="card with-list">
        <div className="page-head tight">
          <h2>{t(locale, "admin.tabAccounts")}</h2>
          <label className="search-box">
            <IconSearch size={18} />
            <input type="search" placeholder={t(locale, "admin.searchAccounts")} aria-label={t(locale, "admin.searchAccounts")} value={aq} onChange={(e) => setAq(e.target.value)} />
          </label>
        </div>
        {error && !pending && <p className="error" role="alert">{t(locale, "common.error", { message: error })}</p>}
        {!accounts ? <ListSkeleton /> : (
          <div className="table-wrap">
            <table className="admin-table stack">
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
                    <td className="lead"><span className={`avatar tone-${avatarTone(a.name)}`} aria-hidden="true">{a.name.trim().charAt(0).toUpperCase()}</span><span><b>{a.name}</b><span className="muted">{t(locale, a.kind === "shop" ? "admin.kind.shop" : "admin.kind.personal")} · {day(a.created_at)}</span></span></td>
                    <td data-label={t(locale, "admin.col.owner")}><span dir="ltr">{a.owner_emails || "—"}</span></td>
                    <td data-label={t(locale, "admin.col.members")} className="num">{a.members}</td>
                    <td data-label={t(locale, "admin.col.invites")} className="num">{a.invites}</td>
                    <td data-label={t(locale, "admin.col.customers")} className="num">{a.customers}</td>
                    <td data-label={t(locale, "admin.col.debts")} className="num">{a.debts} ({a.open_debts})</td>
                    <td className="act"><button className="btn btn-sm btn-soft" onClick={() => setOpenAccount(a.id)}>{t(locale, "admin.manage")}</button></td>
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
