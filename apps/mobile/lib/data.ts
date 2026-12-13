import { useCallback, useEffect, useState } from "react";
import { listAccountTransactions, listAllDebts, type AccountTxRow, type DebtRow } from "@dyonee/core";
import { supabase } from "./supabase";
import { useApp } from "./app";
import { syncReminders } from "./notifications";

/** All debts (open and paid) and recent transactions of the current account. Reloads after any change. */
export function useAccountData(withTxs = false) {
  const { account, version, locale } = useApp();
  const [debts, setDebts] = useState<DebtRow[] | null>(null);
  const [txs, setTxs] = useState<AccountTxRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || !account) return;
    try {
      const since = new Date();
      since.setMonth(since.getMonth() - 6, 1);
      const [d, tx] = await Promise.all([
        listAllDebts(supabase, account.id),
        withTxs ? listAccountTransactions(supabase, account.id, since.toISOString()) : Promise.resolve([] as AccountTxRow[]),
      ]);
      setDebts(d);
      syncReminders(account.id, d, locale).catch(() => null);
      setTxs(tx);
      setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [account, withTxs, locale]);

  useEffect(() => { load(); }, [load, version]);
  return { debts, txs, error, reload: load };
}
