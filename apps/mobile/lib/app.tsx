import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { listAccounts, saveDevice, type AccountRow, type Locale } from "@dyonee/core";
import { supabase } from "./supabase";
import { applyDirection, deviceLocale } from "./locale";
import { registerForPush } from "./notifications";

interface AppState {
  locale: Locale;
  setLocale: (l: Locale) => void;
  /** true when the new language needs a restart to flip the layout direction */
  needsRestart: boolean;
  session: Session | null | undefined;
  accounts: AccountRow[] | null;
  account: AccountRow | null;
  setAccountId: (id: string) => void;
  reloadAccounts: () => Promise<void>;
  /** bumped after any change, so lists reload */
  version: number;
  bump: () => void;
  pushToken: string | null;
  enablePush: () => Promise<void>;
  error: string | null;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(deviceLocale);
  const [needsRestart, setNeedsRestart] = useState(false);
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { applyDirection(locale); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    setNeedsRestart(applyDirection(l));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const reloadAccounts = useCallback(async () => {
    if (!supabase) return;
    try {
      const rows = await listAccounts(supabase);
      setAccounts(rows);
      setAccountId((cur) => cur ?? rows[0]?.id ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const enablePush = useCallback(async () => {
    if (!supabase) return;
    const token = await registerForPush();
    setPushToken(token);
    if (token) await saveDevice(supabase, token, Platform.OS === "ios" ? "ios" : "android", locale);
  }, [locale]);

  useEffect(() => {
    if (session) {
      reloadAccounts();
      enablePush().catch(() => null);
    } else {
      setAccounts(null);
      setAccountId(null);
    }
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<AppState>(() => ({
    locale, setLocale, needsRestart, session, accounts,
    account: accounts?.find((a) => a.id === accountId) ?? accounts?.[0] ?? null,
    setAccountId, reloadAccounts, version, bump: () => setVersion((v) => v + 1),
    pushToken, enablePush, error,
  }), [locale, setLocale, needsRestart, session, accounts, accountId, reloadAccounts, version, pushToken, enablePush, error]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
