import { File, Paths } from "expo-file-system";
import type { AccountRow, AccountTxRow, DebtRow } from "@dyonee/core";

/**
 * The last data this person saw, so the app opens with it right away (also without internet) while the fresh copy loads.
 * It sits in the app's own private cache folder, which phone backups skip, and signing out deletes it.
 */
export interface AccountData { debts: DebtRow[]; txs: AccountTxRow[] }
interface Saved { v: 1; userId: string; accounts: AccountRow[]; data: Record<string, AccountData> }

const MAX_ACCOUNTS = 3;
const file = () => new File(Paths.cache, "last-data.json");

let saved: Saved | null = null;
try {
  const f = file();
  const s = f.exists ? (JSON.parse(f.textSync()) as Saved) : null;
  if (s?.v === 1 && Array.isArray(s.accounts)) saved = s;
} catch { /* unreadable: start without it */ }

export const savedCopy = (): Readonly<Saved> | null => saved;

let timer: ReturnType<typeof setTimeout> | null = null;
/** Written a moment later, so it never slows down what is on the screen. */
function writeSoon() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    try { if (saved) file().write(JSON.stringify(saved)); } catch { /* no space: work without it */ }
  }, 500);
}

/** Merge into the saved copy. A different person's copy is dropped, never mixed. */
export function saveCopy(userId: string, patch: { accounts?: AccountRow[]; accountId?: string; data?: AccountData }) {
  const base: Saved = saved && saved.userId === userId ? saved : { v: 1, userId, accounts: [], data: {} };
  if (patch.accounts) base.accounts = patch.accounts;
  if (patch.accountId && patch.data) {
    delete base.data[patch.accountId]; // re-added last, so the oldest account is the one dropped
    base.data[patch.accountId] = patch.data;
    for (const id of Object.keys(base.data).slice(0, -MAX_ACCOUNTS)) delete base.data[id];
  }
  saved = base;
  writeSoon();
}

export function clearCopy() {
  saved = null;
  if (timer) { clearTimeout(timer); timer = null; }
  try { const f = file(); if (f.exists) f.delete(); } catch { /* nothing to delete */ }
}
