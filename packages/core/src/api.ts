import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountKind, CurrencyCode, DebtDirection, DebtStatus, Locale, Minor, TransactionKind } from "./types.ts";

/** Data access shared by the web and mobile apps. Row-level security limits every call to the user's own accounts. */

export interface AccountRow {
  id: string;
  kind: AccountKind;
  name: string;
  currency: CurrencyCode;
  locale: Locale;
}

export interface DebtRow {
  id: string;
  account_id: string;
  contact_id: string;
  direction: DebtDirection;
  title: string;
  currency: CurrencyCode;
  due_date: string | null;
  status: DebtStatus;
  balance: Minor;
  created_at: string;
  contact: { name: string; phone: string | null } | null;
}

export interface TxRow {
  id: string;
  kind: TransactionKind;
  amount: Minor;
  method: string | null;
  note: string | null;
  occurred_at: string;
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// --- Auth: email sign-in link (magic link). The code functions stay for when custom SMTP allows a 6-digit code.

/** Email a sign-in link. redirectTo must be listed in Supabase → Authentication → URL Configuration. */
export async function sendLoginLink(db: SupabaseClient, email: string, redirectTo: string) {
  const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: redirectTo } });
  if (error) throw new Error(error.message);
}

/** Finish sign-in from the link's URL (tokens arrive in the #fragment, or a ?code= with PKCE). */
export async function completeLoginFromUrl(db: SupabaseClient, url: string): Promise<boolean> {
  const query = url.includes("?") ? url.split("?")[1]!.split("#")[0]! : "";
  const hash = url.includes("#") ? url.split("#")[1]! : "";
  const params = new URLSearchParams(hash || query);
  const err = params.get("error_description");
  if (err) throw new Error(err);
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (access_token && refresh_token) {
    const { error } = await db.auth.setSession({ access_token, refresh_token });
    if (error) throw new Error(error.message);
    return true;
  }
  const code = new URLSearchParams(query).get("code");
  if (code) {
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (error) throw new Error(error.message);
    return true;
  }
  return false;
}

export async function sendLoginCode(db: SupabaseClient, email: string) {
  const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw new Error(error.message);
}

export async function verifyLoginCode(db: SupabaseClient, email: string, code: string) {
  const { error } = await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
  if (error) throw new Error(error.message);
}

export async function signOut(db: SupabaseClient) {
  await db.auth.signOut();
}

// --- Accounts

export async function listAccounts(db: SupabaseClient): Promise<AccountRow[]> {
  return check(await db.from("accounts").select("id, kind, name, currency, locale").order("created_at")) as AccountRow[];
}

export async function createAccount(db: SupabaseClient, kind: AccountKind, name: string, locale: Locale): Promise<string> {
  return check(await db.rpc("create_account", { p_kind: kind, p_name: name.trim(), p_locale: locale })) as string;
}

// --- Debts

export async function listDebts(db: SupabaseClient, accountId: string, status: DebtStatus = "open"): Promise<DebtRow[]> {
  const rows = check(
    await db
      .from("debt_balances")
      .select("id, account_id, contact_id, direction, title, currency, due_date, status, balance, created_at, contact:contacts(name, phone)")
      .eq("account_id", accountId)
      .eq("status", status)
      .order("due_date", { ascending: true, nullsFirst: false }),
  );
  return rows as unknown as DebtRow[];
}

export async function getDebt(db: SupabaseClient, debtId: string): Promise<{ debt: DebtRow; txs: TxRow[] }> {
  const debt = check(
    await db
      .from("debt_balances")
      .select("id, account_id, contact_id, direction, title, currency, due_date, status, balance, created_at, contact:contacts(name, phone)")
      .eq("id", debtId)
      .single(),
  ) as unknown as DebtRow;
  const txs = check(
    await db.from("transactions").select("id, kind, amount, method, note, occurred_at").eq("debt_id", debtId).order("occurred_at", { ascending: false }),
  ) as TxRow[];
  return { debt, txs };
}

export interface NewDebt {
  accountId: string;
  contactName: string;
  contactPhone?: string;
  direction: DebtDirection;
  title?: string;
  amount: Minor;
  dueDate?: string | null;
}

export async function addDebt(db: SupabaseClient, d: NewDebt): Promise<string> {
  return check(
    await db.rpc("add_debt", {
      p_account_id: d.accountId,
      p_contact_name: d.contactName,
      p_contact_phone: d.contactPhone ?? null,
      p_direction: d.direction,
      p_title: d.title ?? "",
      p_amount: d.amount,
      p_due_date: d.dueDate || null,
    }),
  ) as string;
}

export async function recordPayment(db: SupabaseClient, debtId: string, amount: Minor, method = "cash"): Promise<Minor> {
  return check(await db.rpc("record_payment", { p_debt_id: debtId, p_amount: amount, p_method: method })) as Minor;
}

/** Totals for the home card and dashboard. */
export function summarize(debts: { balance: Minor; due_date: string | null; status: string }[], today = new Date()) {
  const todayIso = today.toISOString().slice(0, 10);
  let total = 0;
  let overdue = 0;
  let overdueCount = 0;
  for (const d of debts) {
    if (d.status !== "open") continue;
    total += d.balance;
    if (d.due_date && d.due_date < todayIso) {
      overdue += d.balance;
      overdueCount += 1;
    }
  }
  return { total, overdue, overdueCount, open: debts.filter((d) => d.status === "open").length };
}

export interface AccountTxRow {
  kind: TransactionKind;
  amount: Minor;
  occurred_at: string;
}

/** Transactions of one account since a date, for the insights charts. */
export async function listAccountTransactions(db: SupabaseClient, accountId: string, sinceIso: string): Promise<AccountTxRow[]> {
  const rows = check(
    await db
      .from("transactions")
      .select("kind, amount, occurred_at, debt:debts!inner(account_id)")
      .eq("debt.account_id", accountId)
      .gte("occurred_at", sinceIso)
      .order("occurred_at"),
  ) as unknown as (AccountTxRow & { debt: unknown })[];
  return rows.map(({ kind, amount, occurred_at }) => ({ kind, amount, occurred_at }));
}

/** Save this device's push token so the server can send notifications. */
export async function saveDevice(db: SupabaseClient, pushToken: string, platform: "ios" | "android" | "web", locale: Locale) {
  const { data } = await db.auth.getUser();
  if (!data.user) return;
  const { error } = await db
    .from("devices")
    .upsert({ user_id: data.user.id, push_token: pushToken, platform, locale, updated_at: new Date().toISOString() }, { onConflict: "push_token" });
  if (error) throw new Error(error.message);
}
