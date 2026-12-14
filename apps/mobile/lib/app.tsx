import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import type { Session } from "@supabase/supabase-js";
import { canEditRole, isSuspended, listAccounts, saveDevice, signOut, type AccountRow, type Locale } from "@dyonee/core";
import { supabase } from "./supabase";
import { applyDirection, deviceLocale } from "./locale";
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

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [locale, setLocaleState] = useState<Locale>(deviceLocale);
  const [needsRestart, setNeedsRestart] = useState(false);
  // null until the person picks; until then the phone setting decides the starting look.
  const [savedTheme, setThemeState] = useState<ThemeChoice | null>(null);
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [accountId, setAccountIdState] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Restore saved preferences.
  useEffect(() => {
    (async () => {
      const [l, th, acc] = await Promise.all([
        SecureStore.getItemAsync("locale"), SecureStore.getItemAsync("theme"), SecureStore.getItemAsync("account"),
      ]);
      if (l === "ar" || l === "he" || l === "en" || l === "ru") { setLocaleState(l); setNeedsRestart(applyDirection(l)); }
      else applyDirection(locale);
      if (th === "light" || th === "dark") setThemeState(th);
      if (acc) setAccountIdState(acc);
    })().catch(() => null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // A suspended account is signed out right away.
  const [suspendedNotice, setSuspendedNotice] = useState(false);
  useEffect(() => {
    if (!session || !supabase) return;
    const db = supabase;
    isSuspended(db).then((yes) => { if (yes) { setSuspendedNotice(true); signOut(db); } });
  }, [session]);

  const reloadAccounts = useCallback(async () => {
    if (!supabase) return;
    try { setAccounts(await listAccounts(supabase)); } catch (e) { setError((e as Error).message); }
  }, []);

  const enablePush = useCallback(async () => {
    if (!supabase) return;
    const token = await registerForPush();
    setPushToken(token);
    if (token) await saveDevice(supabase, token, Platform.OS === "ios" ? "ios" : "android", locale);
  }, [locale]);

  useEffect(() => {
    if (session) { reloadAccounts(); enablePush().catch(() => null); }
    else { setAccounts(null); }
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const account = accounts?.find((a) => a.id === accountId) ?? accounts?.[0] ?? null;

  const value = useMemo<AppState>(() => ({
    locale, setLocale, needsRestart, themeChoice, setThemeChoice, dark, c, ui, session, accounts, account,
    setAccountId, reloadAccounts, version, bump: () => setVersion((v) => v + 1), pushToken, enablePush, error, suspendedNotice,
    canEdit: canEditRole(account?.role),
  }), [locale, setLocale, needsRestart, themeChoice, setThemeChoice, dark, c, ui, session, accounts, account, setAccountId, reloadAccounts, version, pushToken, enablePush, error, suspendedNotice]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
