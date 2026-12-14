"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import {
  appName, canEditRole, isAdmin, isSuspended, signOut, listAccountTransactions, listAccounts, listAllDebts, t,
  type AccountRow, type AccountTxRow, type DebtRow, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { IconBolt, IconChart, IconGear, IconHome, IconList, IconLogout, IconPlus, Logo } from "../../components/Icons";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Onboarding } from "./Onboarding";
import { InvitesBanner } from "./InvitesBanner";
import { AccountSwitcher } from "./AccountSwitcher";
import { LanguageSelect } from "../../components/LanguageSelect";
import { Overview } from "./Overview";
import { DebtsView } from "./DebtsView";
import { Insights } from "./Insights";
import { SettingsView } from "./SettingsView";
import { AddDebtModal } from "./AddDebtModal";
import { DebtDrawer } from "./DebtDrawer";
import { SignOutDialog } from "./SignOutDialog";
import { QuickEntry, type QuickKind } from "./QuickEntry";

export type View = "overview" | "debts" | "insights" | "settings";
const VIEWS: View[] = ["overview", "debts", "insights", "settings"];

export interface AppCtx {
  locale: Locale;
  account: AccountRow;
  debts: DebtRow[];
  txs: AccountTxRow[];
  reload: () => Promise<void>;
  openDebt: (id: string) => void;
  openAdd: () => void;
  /** quick add-to-debt or payment for one customer, without opening it */
  openQuick: (debtId: string, kind: QuickKind) => void;
  toast: (msg: string) => void;
  go: (v: View) => void;
  /** false for view-only members: hide every button that changes data */
  canEdit: boolean;
}

export function DashboardApp({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [debts, setDebts] = useState<DebtRow[] | null>(null);
  const [txs, setTxs] = useState<AccountTxRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The open tab lives in the address (#customers etc.), so switching language or reloading keeps you on it.
  const [view, setViewState] = useState<View>("overview");
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (VIEWS.includes(h as View)) setViewState(h as View);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const setView = useCallback((v: View) => {
    setViewState(v);
    history.replaceState(null, "", v === "overview" ? window.location.pathname + window.location.search : `#${v}`);
  }, []);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [quick, setQuick] = useState<{ debtId?: string; kind?: QuickKind } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const suspended = useRef(false);
  useEffect(() => { if (session === null) router.replace(`/${locale}/auth${suspended.current ? "?suspended=1" : ""}`); }, [session, router, locale]);

  const loadAccounts = useCallback(async () => {
    if (!supabase) return;
    try {
      const rows = await listAccounts(supabase);
      setAccounts(rows);
      const saved = localStorage.getItem("dyonee-account");
      setAccountId((cur) => (cur && rows.some((r) => r.id === cur) ? cur : rows.some((r) => r.id === saved) ? saved : rows[0]?.id ?? null));
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { if (session) loadAccounts(); }, [session, loadAccounts]);
  // The owner's account goes to the admin page instead.
  // Keep showing "Loading" until we know, so the admin never sees the shop setup page flash by.
  const [notAdmin, setNotAdmin] = useState(false);
  useEffect(() => {
    if (!session || !supabase) return;
    isAdmin(supabase).then((yes) => { if (yes) router.replace(`/${locale}/admin`); else setNotAdmin(true); }, () => setNotAdmin(true));
  }, [session, router, locale]);
  // A suspended account is signed out right away.
  useEffect(() => {
    if (!session || !supabase) return;
    const db = supabase;
    isSuspended(db).then((yes) => { if (yes) { suspended.current = true; signOut(db); } });
  }, [session, router, locale]);

  const account = accounts?.find((a) => a.id === accountId) ?? null;

  const reload = useCallback(async () => {
    if (!supabase || !account) return;
    try {
      const since = new Date();
      since.setMonth(since.getMonth() - 6, 1);
      const [d, tx] = await Promise.all([listAllDebts(supabase, account.id), listAccountTransactions(supabase, account.id, since.toISOString())]);
      setDebts(d);
      setTxs(tx);
    } catch (e) { setError((e as Error).message); }
  }, [account]);
  useEffect(() => { setDebts(null); reload(); }, [reload]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  if (!supabase) return <div className="shell"><p className="error">{t(locale, "setup.missing")}</p></div>;
  if (error) return <div className="shell"><p className="error">{t(locale, "common.error", { message: error })}</p></div>;
  if (!session || !accounts || !notAdmin) return <div className="shell"><p className="muted">{t(locale, "common.loading")}</p></div>;
  if (accounts.length === 0 || !account || creatingAccount) {
    return (
      <div className="shell auth-wrap" style={{ flexDirection: "column" }}>
        {!creatingAccount && <div style={{ width: "min(520px, 100%)" }}><InvitesBanner db={supabase} locale={locale}
          onJoined={async (id) => { setAccountId(id); localStorage.setItem("dyonee-account", id); await loadAccounts(); }} /></div>}
        <Onboarding db={supabase} locale={locale} onCreated={async (id) => {
          setCreatingAccount(false); setAccountId(id); localStorage.setItem("dyonee-account", id); await loadAccounts();
        }} onCancel={accounts.length > 0 ? () => setCreatingAccount(false) : undefined} />
      </div>
    );
  }

  const ctx: AppCtx = {
    locale, account, debts: debts ?? [], txs, reload, toast, canEdit: canEditRole(account.role),
    openDebt: (id) => setOpenId(id), openAdd: () => setAdding(true), openQuick: (debtId, kind) => setQuick({ debtId, kind }), go: setView,
  };
  // "Owed to me" accounts add a customer; "I owe" accounts add a debt.
  const addLabel = t(locale, account.kind === "shop" ? "action.addCustomer" : "action.addDebt");
  const nav: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: t(locale, "dash.overview"), icon: <IconHome /> },
    { id: "debts", label: t(locale, account.kind === "shop" ? "nav.customers" : "nav.debts"), icon: <IconList /> },
    { id: "insights", label: t(locale, "nav.insights"), icon: <IconChart /> },
    { id: "settings", label: t(locale, "nav.settings"), icon: <IconGear /> },
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <a href={`/${locale}`} className="logo"><Logo />{appName(locale)}</a>
        {ctx.canEdit && <button className="btn btn-primary btn-block" onClick={() => setAdding(true)}><IconPlus /> {addLabel}</button>}
        {ctx.canEdit && <button className="btn btn-soft btn-block" onClick={() => setQuick({})}><IconBolt /> {t(locale, "quick.open")}</button>}
        <nav className="nav" aria-label={t(locale, "nav.menu")}>
          {nav.map((n) => <button key={n.id} aria-current={view === n.id ? "page" : undefined} onClick={() => setView(n.id)}>{n.icon}{n.label}</button>)}
        </nav>
        <div style={{ marginTop: "auto" }} className="section">
          <div className="muted" style={{ fontSize: 12 }}>{t(locale, "acct.label")}</div>
          <b>{account.name}</b>
          <div className="muted">{t(locale, account.kind === "shop" ? "mode.shop" : "mode.personal")}</div>
          {account.role !== "owner" && <span className="chip" style={{ marginTop: 6 }}>{t(locale, account.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}</span>}
          <button className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => setSigningOut(true)}><IconLogout size={18} /> {t(locale, "auth.signOut")}</button>
        </div>
      </aside>

      <main className="main">
        <div className="page-head">
          <div>
            <div className="muted">{greeting(locale)}</div>
            <h1>{view === "overview" ? account.name : nav.find((n) => n.id === view)!.label}</h1>
          </div>
          <div className="topbar-actions">
            <AccountSwitcher locale={locale} accounts={accounts} current={account}
              onPick={(id) => { setAccountId(id); localStorage.setItem("dyonee-account", id); setView("overview"); }}
              onAdd={() => setCreatingAccount(true)} />
            <LanguageSelect locale={locale} />
            <ThemeToggle locale={locale} />
            {ctx.canEdit && <button className="btn btn-soft" onClick={() => setQuick({})} aria-label={t(locale, "quick.open")} title={t(locale, "quick.open")}><IconBolt /> <span className="desktop-only">{t(locale, "quick.open")}</span></button>}
            {ctx.canEdit && <button className="btn btn-primary desktop-only" onClick={() => setAdding(true)}><IconPlus /> {addLabel}</button>}
          </div>
        </div>

        <InvitesBanner db={supabase} locale={locale} toast={toast}
          onJoined={async (id) => { setAccountId(id); localStorage.setItem("dyonee-account", id); await loadAccounts(); setView("overview"); }} />
        {!ctx.canEdit && <p className="notice info" role="status">👁 {t(locale, "share.viewOnlyNote")}</p>}
        {!debts ? <p className="muted">{t(locale, "common.loading")}</p> : (
          <>
            {view === "overview" && <Overview {...ctx} />}
            {view === "debts" && <DebtsView {...ctx} />}
            {view === "insights" && <Insights {...ctx} />}
            {view === "settings" && <SettingsView {...ctx} db={supabase} email={session.user.email ?? ""} accounts={accounts}
              onAccountsChanged={loadAccounts} onAddAccount={() => setCreatingAccount(true)} onSignOut={() => setSigningOut(true)} />}
          </>
        )}
      </main>

      {ctx.canEdit && <button className="btn btn-primary fab" onClick={() => setAdding(true)}><IconPlus /> {addLabel}</button>}
      <nav className="bottom-nav" aria-label={t(locale, "nav.menu")}>
        {nav.map((n) => <button key={n.id} aria-current={view === n.id ? "page" : undefined} onClick={() => setView(n.id)}>{n.icon}{n.label}</button>)}
      </nav>

      {quick && <QuickEntry {...ctx} db={supabase} initialDebtId={quick.debtId} initialKind={quick.kind} onClose={() => setQuick(null)} />}
      {signingOut && <SignOutDialog db={supabase} locale={locale} email={session.user.email ?? ""} onClose={() => setSigningOut(false)} />}
      {adding && <AddDebtModal {...ctx} db={supabase} onClose={(newId) => { setAdding(false); if (newId) { reload(); setOpenId(newId); toast(t(locale, "toast.added")); } }} />}
      {openId && <DebtDrawer {...ctx} db={supabase} debtId={openId} onClose={() => setOpenId(null)} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}

function greeting(locale: Locale) {
  const h = new Date().getHours();
  return t(locale, h < 12 ? "home.greetMorning" : h < 17 ? "home.greetAfternoon" : "home.greeting");
}
