import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState as Phone, Platform, useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import type { Session } from "@supabase/supabase-js";
import { canEditRole, isSuspended, listAccounts, saveDevice, signOut, type AccountRow, type Locale } from "@dyonee/core";
import { supabase } from "./supabase";
import { applyDirection, deviceLocale } from "./locale";
import { clearCopy, saveCopy, savedCopy } from "./cache";
import { clearData } from "./data";
import { registerForPush } from "./notifications";
import { DARK, LIGHT, makeUi, type Colors, type ThemeChoice, type Ui } from "./theme";

interface AppState {
  locale: Locale;
  setLocale: (l: Locale) => void;
  needsRestart: boolean;
  themeChoice: ThemeChoice;
  setThemeChoice: (c: ThemeChoice) => void;
  dark: boolean;
  c: Colors;
  ui: Ui;
  session: Session | null | undefined;
  accounts: AccountRow[] | null;
  account: AccountRow | null;
  setAccountId: (id: string) => void;
  reloadAccounts: () => Promise<void>;
  version: number;
  bump: () => void;
  pushToken: string | null;
  enablePush: () => Promise<void>;
  error: string | null;
  /** set when the account was signed out because it is suspended */
  suspendedNotice: boolean;
  /** false for view-only members: hide every button that changes data */
  canEdit: boolean;
}

/** Read before the first screen is drawn, so the app doesn't start in one look and jump to another. */
function saved(key: string): string | null {
  try { return SecureStore.getItem(key); } catch { return null; }
}
const savedLocale = (): Locale | null => { const l = saved("locale"); return l === "ar" || l === "he" || l === "en" || l === "ru" ? l : null; };

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [locale, setLocaleState] = useState<Locale>(() => savedLocale() ?? deviceLocale());
  const [needsRestart, setNeedsRestart] = useState(false);
  // null until the person picks; until then the phone setting decides the starting look.
  const [savedTheme, setThemeState] = useState<ThemeChoice | null>(() => { const th = saved("theme"); return th === "light" || th === "dark" ? th : null; });
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(() => { const a = savedCopy()?.accounts; return a?.length ? [...a] : null; });
  const [accountId, setAccountIdState] = useState<string | null>(() => saved("account"));
  const [version, setVersion] = useState(0);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (applyDirection(locale)) setNeedsRestart(savedLocale() !== null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const themeChoice: ThemeChoice = savedTheme ?? (scheme === "dark" ? "dark" : "light");
  const dark = themeChoice === "dark";
  const c = dark ? DARK : LIGHT;
  const ui = useMemo(() => makeUi(c), [c]);
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => null); }, [c.bg]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    setNeedsRestart(applyDirection(l));
    SecureStore.setItemAsync("locale", l).catch(() => null);
  }, []);
  const setThemeChoice = useCallback((t: ThemeChoice) => {
    setThemeState(t);
    SecureStore.setItemAsync("theme", t).catch(() => null);
  }, []);
  const setAccountId = useCallback((id: string) => {
    setAccountIdState(id);
    SecureStore.setItemAsync("account", id).catch(() => null);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    // No internet while renewing the sign-in is not the same as signed out: keep showing the saved copy.
    supabase.auth.getSession().then(({ data, error: e }) => { if (data.session || !e || !savedCopy()) setSession(data.session); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e !== "INITIAL_SESSION") setSession(s); });
    return () => data.subscription.unsubscribe();
  }, []);

  // Follow the person, not the session object, which is renewed every hour.
  const userId = session?.user.id ?? null;

  // A suspended account is signed out right away.
  const [suspendedNotice, setSuspendedNotice] = useState(false);
  useEffect(() => {
    if (!userId || !supabase) return;
    const db = supabase;
    isSuspended(db).then((yes) => { if (yes) { setSuspendedNotice(true); signOut(db); } });
  }, [userId]);

  const reloadAccounts = useCallback(async () => {
    if (!supabase || !userId) return;
    try { const rows = await listAccounts(supabase); setAccounts(rows); saveCopy(userId, { accounts: rows }); setError(null); }
    catch (e) { if (!savedCopy()) setError((e as Error).message); }
  }, [userId]);

  const enablePush = useCallback(async () => {
    if (!supabase) return;
    const token = await registerForPush();
    setPushToken(token);
    if (token) await saveDevice(supabase, token, Platform.OS === "ios" ? "ios" : "android", locale);
  }, [locale]);

  useEffect(() => {
    if (userId) {
      const copy = savedCopy();
      if (copy && copy.userId !== userId) { clearCopy(); clearData(); setAccounts(null); }
      reloadAccounts(); enablePush().catch(() => null);
    } else if (session === null) { clearCopy(); clearData(); setAccounts(null); }
  }, [userId, session === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming back to the app after a while: fetch what others changed meanwhile.
  useEffect(() => {
    let left = 0;
    const sub = Phone.addEventListener("change", (s) => {
      if (s === "background") left = Date.now();
      else if (s === "active" && left && Date.now() - left > 60_000) { left = 0; setVersion((v) => v + 1); }
    });
    return () => sub.remove();
  }, []);

  const account = accounts?.find((a) => a.id === accountId) ?? accounts?.[0] ?? null;

  const value = useMemo<AppState>(() => ({
    locale, setLocale, needsRestart, themeChoice, setThemeChoice, dark, c, ui, session, accounts, account,
    setAccountId, reloadAccounts, version, bump: () => setVersion((v) => v + 1), pushToken, enablePush, error, suspendedNotice,
    canEdit: canEditRole(account?.role),
  }), [locale, setLocale, needsRestart, themeChoice, setThemeChoice, dark, c, ui, session, accounts, account, setAccountId, reloadAccounts, version, pushToken, enablePush, error, suspendedNotice]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
