"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import {
  appName, canEditRole, errorText, isAdmin, isSuspended, lastReminders, logReminder, signOut, listAccountTransactions, listAccounts, listAllDebts, t,
  type AccountRow, type AccountTxRow, type DebtRow, type Locale,
} from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { clearCache, readCache, writeCache } from "../../../lib/cache";
import { catchInviteCode } from "../../../lib/invite";
import { IconBolt, IconChart, IconGear, IconHistory, IconHome, IconList, IconLogout, IconPlus, IconSend, Logo } from "../../components/Icons";
import { forgetSteps } from "../../components/Overlay";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Onboarding } from "./Onboarding";
import { InvitesBanner } from "./InvitesBanner";
import { AccountSwitcher } from "./AccountSwitcher";
import { LanguageSelect } from "../../components/LanguageSelect";
import { Overview } from "./Overview";
import { DebtsView } from "./DebtsView";
import { SignOutDialog } from "./SignOutDialog";
import { AppSkeleton, ListSkeleton } from "./Skeleton";
import type { QuickKind } from "./QuickEntry";

// Screens that are not needed for the first look are fetched right after it.
const loadHistory = () => import("./HistoryView");
const loadInsights = () => import("./Insights");
const loadSettings = () => import("./SettingsView");
const loadAdd = () => import("./AddDebtModal");
const loadDrawer = () => import("./DebtDrawer");
const loadQuick = () => import("./QuickEntry");
const LATER = [loadDrawer, loadQuick, loadAdd, loadHistory, loadInsights, loadSettings];
const HistoryView = dynamic(() => loadHistory().then((m) => m.HistoryView), { loading: () => <ListSkeleton /> });
const Insights = dynamic(() => loadInsights().then((m) => m.Insights), { loading: () => <ListSkeleton /> });
const SettingsView = dynamic(() => loadSettings().then((m) => m.SettingsView), { loading: () => <ListSkeleton /> });
const AddDebtModal = dynamic(() => loadAdd().then((m) => m.AddDebtModal));
const ConfirmDialog = dynamic(() => import("./ConfirmDialog").then((m) => m.ConfirmDialog));
const DebtDrawer = dynamic(() => loadDrawer().then((m) => m.DebtDrawer));
const QuickEntry = dynamic(() => loadQuick().then((m) => m.QuickEntry));

export type View = "overview" | "debts" | "history" | "insights" | "settings";
const VIEWS: View[] = ["overview", "debts", "history", "insights", "settings"];
const VIEW_LABEL = { overview: "dash.overview", debts: "nav.debts", history: "nav.history", insights: "nav.insights", settings: "nav.settings" } as const;

export interface ToastAction { label: string; run: () => Promise<void> }

export interface AppCtx {
  locale: Locale;
  account: AccountRow;
  debts: DebtRow[];
  txs: AccountTxRow[];
  reload: () => Promise<void>;
  openDebt: (id: string) => void;
  openAdd: () => void;
  /** quick add-to-debt or payment, for one customer, without opening it */
  openQuick: (debtId: string, kind: QuickKind) => void;
  /** a short message at the bottom, with one button when there is something to take back */
  toast: (msg: string, action?: ToastAction) => void;
  /** when each debt's customer was last reminded, by debt id */
  reminded: Record<string, string>;
  /** a reminder was opened in WhatsApp or SMS: ask if it was sent, and only then remember it */
  remind: (debtId: string, channel: "whatsapp" | "sms") => void;
  go: (v: View) => void;
  /** false for view-only members: hide every button that changes data */
  canEdit: boolean;
}

export function DashboardApp({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [debts, setDebts] = useState<DebtRow[] | null>(null);
  const [txs, setTxs] = useState<AccountTxRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The open tab lives in the address (#customers etc.), so switching language or reloading keeps you on it.
  const [view, setViewState] = useState<View>("overview");
  const viewNow = useRef<View>("overview");
  viewNow.current = view;
  useEffect(() => {
    catchInviteCode();
    const fromHash = () => {
      const h = window.location.hash.slice(1) || "overview";
      if (VIEWS.includes(h as View)) setViewState(h as View);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("popstate", fromHash);
    return () => { window.removeEventListener("hashchange", fromHash); window.removeEventListener("popstate", fromHash); };
  }, []);
  // Back goes from any screen to the first one, and only from there out of the app.
  const setView = useCallback((v: View) => {
    if (v === viewNow.current) return;
    const url = v === "overview" ? window.location.pathname + window.location.search : `#${v}`;
    history[viewNow.current === "overview" ? "pushState" : "replaceState"](null, "", url);
    setViewState(v);
  }, []);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; action?: ToastAction } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const [reminded, setReminded] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<{ debtId: string; channel: "whatsapp" | "sms" } | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [quick, setQuick] = useState<{ debtId?: string; kind?: QuickKind } | null>(null);

  // The owner's account goes to the admin page instead.
  // Keep showing the loading page until we know, so the admin never sees the shop setup page flash by.
  const [notAdmin, setNotAdmin] = useState(false);

  // Open with what this person saw last time; the fresh copy replaces it as soon as it arrives.
  useEffect(() => {
    const c = readCache();
    if (!c || c.accounts.length === 0) return;
    const saved = localStorage.getItem("dyonee-account");
    const id = c.accounts.some((a) => a.id === saved) ? saved! : c.accounts[0]!.id;
    setEmail(c.email); setAccounts(c.accounts); setAccountId(id); setNotAdmin(true);
    if (c.data[id]) { setDebts(c.data[id].debts); setTxs(c.data[id].txs); }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    // No connection while renewing the sign-in is not the same as signed out: keep showing the saved copy.
    supabase.auth.getSession().then(({ data, error }) => { if (data.session || !error) setSession(data.session); else setError(errorText(locale, error.message)); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e !== "INITIAL_SESSION") setSession(s); });
    return () => data.subscription.unsubscribe();
  }, [locale]);

  // Everything below follows the person, not the session: the session object is renewed every time the tab
  // comes back into view, and reloading the whole app each time made it flash.
  const userId = session?.user.id ?? null;
  const user = useRef<{ id: string; email: string } | null>(null);
  user.current = session ? { id: session.user.id, email: session.user.email ?? "" } : null;
  const shownAccount = useRef<string | null>(null);
  shownAccount.current = accountId;

  const suspended = useRef(false);
  useEffect(() => {
    if (session !== null) return;
    clearCache();
    forgetSteps();
    router.replace(`/${locale}/auth${suspended.current ? "?suspended=1" : ""}`);
  }, [session, router, locale]);

  const loadedAt = useRef(0);
  const loadData = useCallback(async (id: string) => {
    if (!supabase || !user.current) return;
    const who = user.current;
    const db = supabase;
    // Nice to know, never in the way.
    lastReminders(db, id).then((r) => { if (shownAccount.current === id) setReminded(r); }, () => null);
    try {
      const since = new Date();
      since.setMonth(since.getMonth() - 6, 1);
      const [d, tx] = await Promise.all([listAllDebts(db, id), listAccountTransactions(db, id, since.toISOString())]);
      writeCache(who, { accountId: id, data: { debts: d, txs: tx } });
      if (shownAccount.current !== id) return; // switched to another account meanwhile
      setDebts(d); setTxs(tx); setError(null);
      loadedAt.current = Date.now();
    } catch (e) { if (shownAccount.current === id) setError(errorText(locale, e)); }
  }, [locale]);

  const loadAccounts = useCallback(async () => {
    if (!supabase || !user.current) return;
    const who = user.current;
    try {
      const rows = await listAccounts(supabase);
      writeCache(who, { accounts: rows });
      setAccounts(rows);
      const saved = localStorage.getItem("dyonee-account");
      setAccountId((cur) => (cur && rows.some((r) => r.id === cur) ? cur : rows.some((r) => r.id === saved) ? saved : rows[0]?.id ?? null));
      setError(null);
    } catch (e) { setError(errorText(locale, e)); }
  }, [locale]);

  useEffect(() => {
    if (!userId || !supabase) return;
    const db = supabase;
    setEmail(user.current?.email ?? "");
    // The saved copy belongs to someone else: forget it.
    const c = readCache();
    if (c && c.userId !== userId) { clearCache(); setAccounts(null); setAccountId(null); setDebts(null); setTxs([]); setNotAdmin(false); }
    loadAccounts();
    isAdmin(db).then((yes) => { if (yes) { clearCache(); router.replace(`/${locale}/admin`); } else setNotAdmin(true); }, () => setNotAdmin(true));
    // A suspended account is signed out right away.
    isSuspended(db).then((yes) => { if (yes) { suspended.current = true; clearCache(); signOut(db); } });
  }, [userId, loadAccounts, router, locale]);

  // Switching accounts shows that account's saved copy first, too.
  useEffect(() => {
    if (!userId || !accountId) return;
    const c = readCache();
    const hit = c?.userId === userId ? c.data[accountId] : undefined;
    setDebts(hit?.debts ?? null); setTxs(hit?.txs ?? []); setReminded({});
    loadData(accountId);
  }, [userId, accountId, loadData]);

  const account = accounts?.find((a) => a.id === accountId) ?? null;
  const reload = useCallback(async () => { if (accountId) await loadData(accountId); }, [accountId, loadData]);

  // Coming back to the tab after a minute, or online again: fetch what others changed meanwhile.
  useEffect(() => {
    if (!userId) return;
    const refresh = () => { if (accountId && document.visibilityState === "visible" && Date.now() - loadedAt.current > 60_000) loadData(accountId); };
    const online = () => { if (accountId) loadData(accountId); else loadAccounts(); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", online);
    return () => { document.removeEventListener("visibilitychange", refresh); window.removeEventListener("online", online); };
  }, [userId, accountId, loadData, loadAccounts]);

  // Say it at once when the connection goes, instead of after every request has given up.
  useEffect(() => {
    const offline = () => setError(t(locale, "common.offline"));
    if (!navigator.onLine) offline();
    window.addEventListener("offline", offline);
    return () => window.removeEventListener("offline", offline);
  }, [locale]);

  const retry = useCallback(async () => {
    setError(null);
    if (!supabase) return;
    if (!user.current) { const { data, error: e } = await supabase.auth.getSession(); if (e) return setError(errorText(locale, e.message)); return setSession(data.session); }
    await loadAccounts();
    if (accountId) await loadData(accountId);
  }, [accountId, loadAccounts, loadData, locale]);

  // Fetch the other screens once this one is done, so opening them is instant.
  const ready = !!debts;
  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => { for (const load of LATER) load().catch(() => null); }, 600);
    return () => window.clearTimeout(id);
  }, [ready]);

  const toast = useCallback((text: string, action?: ToastAction) => {
    setToastMsg({ text, action });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), action ? 8000 : 2600);
  }, []);
  const remind = useCallback((debtId: string, channel: "whatsapp" | "sms") => setAsking({ debtId, channel }), []);

  // The name of the open screen in the browser's tab and history.
  const kind = account?.kind;
  useEffect(() => {
    if (!kind) return;
    const name = `${t(locale, view === "debts" && kind === "shop" ? "nav.customers" : VIEW_LABEL[view])} · ${appName(locale)}`;
    const put = () => { if (document.title !== name) document.title = name; };
    put();
    // Right after a reload the page puts its own title ("Overview") back once.
    const eye = new MutationObserver(put);
    eye.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => eye.disconnect();
  }, [view, kind, locale]);

  if (!supabase) return <div className="shell"><p className="error">{t(locale, "setup.missing")}</p></div>;
  // Nothing to show yet and no answer: say so, with a way to try again.
  if (error && (!accounts || (!debts && accounts.length > 0))) {
    return (
      <div className="shell auth-wrap">
        <div className="card empty" role="alert" style={{ width: "min(440px, 100%)" }}>
          <Logo size={56} />
          <p style={{ marginBlock: 16 }}>{error}</p>
          <button className="btn btn-primary" onClick={retry}>{t(locale, "common.retry")}</button>
        </div>
      </div>
    );
  }
  if (session === null || !accounts || !notAdmin) return <AppSkeleton label={t(locale, "common.loading")} name={appName(locale)} />;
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
    locale, account, debts: debts ?? [], txs, reload, toast, reminded, remind, canEdit: canEditRole(account.role),
    openDebt: (id) => setOpenId(id), openAdd: () => setAdding(true), openQuick: (debtId, kind) => setQuick({ debtId, kind }), go: setView,
  };
  // "Owed to me" accounts add a customer; "I owe" accounts add a debt.
  const addLabel = t(locale, account.kind === "shop" ? "action.addCustomer" : "action.addDebt");
  const nav: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: t(locale, VIEW_LABEL.overview), icon: <IconHome /> },
    { id: "debts", label: t(locale, account.kind === "shop" ? "nav.customers" : VIEW_LABEL.debts), icon: <IconList /> },
    { id: "insights", label: t(locale, VIEW_LABEL.insights), icon: <IconChart /> },
    { id: "history", label: t(locale, VIEW_LABEL.history), icon: <IconHistory /> },
    { id: "settings", label: t(locale, VIEW_LABEL.settings), icon: <IconGear /> },
  ];

  const tab = (n: (typeof nav)[number], short = false) => (
    <button key={n.id} aria-current={view === n.id ? "page" : undefined} onClick={() => { setView(n.id); window.scrollTo(0, 0); }}>{n.icon}{short && n.id === "overview" ? t(locale, "nav.home") : n.label}</button>
  );

  return (
    <div className="app">
      <aside className="sidebar">
        <a href={`/${locale}`} className="logo"><Logo />{appName(locale)}</a>
        {ctx.canEdit && <button className="btn btn-primary btn-block" onClick={() => setAdding(true)}><IconPlus /> {addLabel}</button>}
        {ctx.canEdit && <button className="btn btn-soft btn-block" onClick={() => setQuick({})}><IconBolt /> {t(locale, "quick.open")}</button>}
        <nav className="nav" aria-label={t(locale, "nav.menu")}>
          {nav.map((n) => tab(n))}
        </nav>
        <div className="side-foot">
          {account.role !== "owner" && <span className="chip soon">{t(locale, account.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}</span>}
          <span className="muted side-email" dir="ltr" title={email}>{email}</span>
          <button className="side-out" onClick={() => setSigningOut(true)}><IconLogout size={18} /> {t(locale, "auth.signOut")}</button>
        </div>
      </aside>

      <main className={`main${view === "overview" ? " is-overview" : ""}`}>
        <header className="app-head">
          <div className="app-title">
            <div className="muted">{greeting(locale)}</div>
            <h1>{view === "overview" ? account.name : nav.find((n) => n.id === view)!.label}</h1>
          </div>
          <div className="app-tools">
            <AccountSwitcher locale={locale} accounts={accounts} current={account}
              onPick={(id) => { setAccountId(id); localStorage.setItem("dyonee-account", id); setView("overview"); }}
              onAdd={() => setCreatingAccount(true)} />
            {/* On phones the language lives in Settings, so the first screen starts with the money. */}
            <span className="desktop-only"><LanguageSelect locale={locale} /></span>
            <span className="head-end">
              <ThemeToggle locale={locale} />
              {ctx.canEdit && <button className="btn btn-soft phone-only" onClick={() => setQuick({})}><IconBolt size={20} /> {t(locale, "quick.open")}</button>}
            </span>
          </div>
        </header>

        {error && (
          <div className="error with-btn" role="alert"><span>{error === t(locale, "common.offline") ? t(locale, "common.oldCopy") : error}</span>
            <button className="btn btn-sm btn-ghost" onClick={retry}>{t(locale, "common.retry")}</button></div>
        )}
        <InvitesBanner db={supabase} locale={locale} toast={toast}
          onJoined={async (id) => { setAccountId(id); localStorage.setItem("dyonee-account", id); await loadAccounts(); setView("overview"); }} />
        {!ctx.canEdit && <p className="notice info" role="status">{t(locale, "share.viewOnlyNote")}</p>}
        {!debts ? <><p className="sr-only" role="status">{t(locale, "common.loading")}</p><ListSkeleton hero={view === "overview"} /></> : (
          <>
            {view === "overview" && <Overview {...ctx} />}
            {view === "debts" && <DebtsView {...ctx} />}
            {view === "history" && <HistoryView key={account.id} {...ctx} db={supabase} />}
            {view === "insights" && <Insights {...ctx} />}
            {view === "settings" && <SettingsView {...ctx} db={supabase} email={email} accounts={accounts}
              onAccountsChanged={loadAccounts} onAddAccount={() => setCreatingAccount(true)} onSignOut={() => setSigningOut(true)} />}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label={t(locale, "nav.menu")}>
        {/* Two equal halves around the add button, so it is in the exact middle although one side has a tab more. */}
        <div>{nav.slice(0, 2).map((n) => tab(n, true))}</div>
        {ctx.canEdit && <button className="nav-add" aria-label={addLabel} onClick={() => setAdding(true)}><span><IconPlus size={26} /></span>{t(locale, "nav.add")}</button>}
        <div>{nav.slice(2).map((n) => tab(n, true))}</div>
      </nav>

      {quick && <QuickEntry {...ctx} db={supabase} initialDebtId={quick.debtId} initialKind={quick.kind} onClose={() => setQuick(null)} />}
      {signingOut && <SignOutDialog db={supabase} locale={locale} email={email} onClose={() => setSigningOut(false)} />}
      {adding && <AddDebtModal {...ctx} db={supabase} onClose={(newId) => { setAdding(false); if (newId) { reload(); setOpenId(newId); toast(t(locale, "toast.added")); } }} />}
      {openId && <DebtDrawer key={openId} {...ctx} db={supabase} debtId={openId} onClose={() => setOpenId(null)} />}
      {asking && (
        <ConfirmDialog locale={locale} tone="primary" icon={<IconSend />}
          title={t(locale, "reminder.sentQ", { name: debts?.find((d) => d.id === asking.debtId)?.contact?.name ?? "" })}
          body={t(locale, "reminder.sentBody")} confirmLabel={t(locale, "reminder.sentYes")} cancelLabel={t(locale, "reminder.sentNo")}
          onCancel={() => setAsking(null)}
          onConfirm={async () => {
            const { debtId, channel } = asking;
            setAsking(null);
            setReminded((r) => ({ ...r, [debtId]: new Date().toISOString() }));
            if (supabase) logReminder(supabase, debtId, channel);
          }} />
      )}
      {toastMsg && (
        <div className={`toast${toastMsg.action ? " with-btn" : ""}`} role="status"><span>{toastMsg.text}</span>
          {toastMsg.action && <button onClick={() => { const { run } = toastMsg.action!; setToastMsg(null); run().catch((e) => toast(errorText(locale, e))); }}>{toastMsg.action.label}</button>}
        </div>
      )}
    </div>
  );
}

function greeting(locale: Locale) {
  const h = new Date().getHours();
  return t(locale, h < 12 ? "home.greetMorning" : h < 17 ? "home.greetAfternoon" : "home.greeting");
}
