import { useCallback, useEffect, useSyncExternalStore } from "react";
import { errorText, lastReminders, listAccountTransactions, listAllDebts, logReminder, type AccountTxRow, type DebtRow, type Locale } from "@dyonee/core";
import { supabase } from "./supabase";
import { useApp } from "./app";
import { savedCopy, saveCopy } from "./cache";
import { syncReminders } from "./notifications";

/**
 * One copy of each account's data for the whole app. Before, every screen fetched its own and showed a spinner each time;
 * now a screen draws at once from this copy and it is refreshed behind the scenes.
 */
interface Entry {
  debts: DebtRow[] | null; txs: AccountTxRow[]; error: string | null; at: number; version: number;
  /** when each debt's customer was last reminded, by debt id */
  reminded: Record<string, string>;
}
const EMPTY: Entry = { debts: null, txs: [], error: null, at: 0, version: -1, reminded: {} };
const FRESH_MS = 20_000;

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const latest = new Map<string, number>();
const loading = new Map<string, { version: number; done: Promise<void> }>();

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function put(id: string, e: Entry) { entries.set(id, e); listeners.forEach((fn) => fn()); }

function read(id: string | undefined): Entry {
  if (!id) return EMPTY;
  let e = entries.get(id);
  if (!e) {
    const s = savedCopy()?.data[id];
    e = s ? { ...EMPTY, debts: s.debts, txs: s.txs } : EMPTY;
    entries.set(id, e);
  }
  return e;
}

/** Forget everything, when signing out. */
export function clearData() { entries.clear(); latest.clear(); loading.clear(); listeners.forEach((fn) => fn()); }

function load(id: string, userId: string, version: number, locale: Locale): Promise<void> {
  const db = supabase;
  if (!db) return Promise.resolve();
  const turn = (latest.get(id) ?? 0) + 1;
  latest.set(id, turn);
  const done = (async () => {
    try {
      const since = new Date();
      since.setMonth(since.getMonth() - 6, 1);
      // The last reminders are nice to know, never in the way.
      const [debts, txs, reminded] = await Promise.all([listAllDebts(db, id), listAccountTransactions(db, id, since.toISOString()), lastReminders(db, id).catch(() => read(id).reminded)]);
      if (latest.get(id) !== turn) return; // a newer load, or a sign-out, came after this one
      put(id, { debts, txs, reminded, error: null, at: Date.now(), version });
      saveCopy(userId, { accountId: id, data: { debts, txs } });
      syncReminders(id, debts, locale).catch(() => null);
    } catch (e) {
      if (latest.get(id) === turn) put(id, { ...read(id), error: errorText(locale, e) });
    } finally {
      if (latest.get(id) === turn) loading.delete(id);
    }
  })();
  loading.set(id, { version, done });
  return done;
}

/** Remember that a reminder to this customer was opened. */
export function remind(accountId: string, debtId: string, channel: "whatsapp" | "sms") {
  const e = read(accountId);
  put(accountId, { ...e, reminded: { ...e.reminded, [debtId]: new Date().toISOString() } });
  if (supabase) logReminder(supabase, debtId, channel);
}

/** All debts (open and paid) and recent transactions of the current account. Reloads after any change. */
export function useAccountData() {
  const { account, version, locale, session } = useApp();
  const id = account?.id;
  const userId = session?.user.id;
  const e = useSyncExternalStore(subscribe, () => read(id));

  useEffect(() => {
    if (!id || !userId) return;
    const now = read(id);
    if (loading.get(id)?.version === version) return;
    if (now.version === version && Date.now() - now.at < FRESH_MS) return;
    load(id, userId, version, locale);
  }, [id, userId, version, locale]);

  const reload = useCallback(async () => { if (id && userId) await load(id, userId, version, locale); }, [id, userId, version, locale]);
  return { debts: e.debts, txs: e.txs, reminded: e.reminded, error: e.error, reload };
}
