"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { listAccounts, signOut, t, type AccountRow, type Locale } from "@dyonee/core";
import { supabase } from "../../../lib/supabase";
import { SignIn } from "./SignIn";
import { Onboarding } from "./Onboarding";
import { Debts } from "./Debts";

/** Decides what to show: sign-in, account setup, or the debts dashboard. */
export function DashboardApp({ locale }: { locale: Locale }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadAccounts = useCallback(async () => {
    if (!supabase) return;
    try {
      const rows = await listAccounts(supabase);
      setAccounts(rows);
      setAccountId((cur) => cur ?? rows[0]?.id ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (session) loadAccounts();
    else setAccounts(null);
  }, [session, loadAccounts]);

  if (!supabase) return <p className="error">{t(locale, "setup.missing")}</p>;
  if (error) return <p className="error">{t(locale, "common.error", { message: error })}</p>;
  if (session === undefined) return <p className="muted">{t(locale, "common.loading")}</p>;
  if (!session) return <SignIn db={supabase} locale={locale} />;
  if (!accounts) return <p className="muted">{t(locale, "common.loading")}</p>;
  if (accounts.length === 0 || !accountId) {
    return <Onboarding db={supabase} locale={locale} onCreated={(id) => { setAccountId(id); loadAccounts(); }} />;
  }

  const account = accounts.find((a) => a.id === accountId) ?? accounts[0]!;
  return (
    <>
      <div className="app-head">
        <div className="actions">
          {accounts.length > 1 && (
            <label className="field" style={{ margin: 0 }}>
              <select aria-label="Account" value={account.id} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <button className="btn btn-ghost inline" onClick={() => supabase && signOut(supabase)}>{t(locale, "auth.signOut")}</button>
      </div>
      <Debts db={supabase} locale={locale} account={account} />
    </>
  );
}
