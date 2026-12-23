import type { AccountRow, AccountTxRow, DebtRow, HistoryData } from "@dyonee/core";
import { getRememberMe } from "./supabase";

/**
 * The last data this person saw, so the app opens with it right away while the fresh copy loads.
 * It is kept in the same place as the sign-in: with "Remember me" off it ends with the tab, and signing out clears it.
 */
const KEY = "dyonee-cache";
const MAX_ACCOUNTS = 3;

export interface AccountData { debts: DebtRow[]; txs: AccountTxRow[] }
export interface Cached { v: 1; userId: string; email: string; accounts: AccountRow[]; data: Record<string, AccountData> }

const store = () => (getRememberMe() ? localStorage : sessionStorage);

export function readCache(): Cached | null {
  try {
    const c = JSON.parse(store().getItem(KEY) ?? "null") as Cached | null;
    return c?.v === 1 && Array.isArray(c.accounts) ? c : null;
  } catch { return null; }
}

/** Merge into the saved copy. A different person's copy is dropped, never mixed. */
export function writeCache(user: { id: string; email: string }, patch: { accounts?: AccountRow[]; accountId?: string; data?: AccountData }) {
  try {
    const old = readCache();
    const base: Cached = old && old.userId === user.id ? old : { v: 1, userId: user.id, email: user.email, accounts: [], data: {} };
    if (patch.accounts) base.accounts = patch.accounts;
    if (patch.accountId && patch.data) {
      delete base.data[patch.accountId]; // re-added last, so the oldest account is the one dropped
      base.data[patch.accountId] = patch.data;
      for (const id of Object.keys(base.data).slice(0, -MAX_ACCOUNTS)) delete base.data[id];
    }
    store().setItem(KEY, JSON.stringify(base));
  } catch { clearCache(); /* storage full or blocked: work without it */ }
}

/**
 * The whole history of the account that was looked at last, so its tab opens at once the next time. It can be thousands of
 * entries, so it lives in memory only: it ends with the page, and signing out clears it with the rest.
 */
let kept: { accountId: string; data: HistoryData } | null = null;
export const keptHistory = (accountId: string) => (kept?.accountId === accountId ? kept.data : null);
export const keepHistory = (accountId: string, data: HistoryData) => { kept = { accountId, data }; };

export function clearCache() {
  kept = null;
  try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* blocked storage */ }
}
