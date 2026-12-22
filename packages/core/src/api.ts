import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_CURRENCY, type AccountKind, type CurrencyCode, type DebtDirection, type DebtStatus, type Locale, type Minor, type TransactionKind } from "./types.ts";

/** Data access shared by the web and mobile apps. Row-level security limits every call to the user's own accounts. */

export interface AccountRow {
  id: string;
  kind: AccountKind;
  name: string;
  currency: CurrencyCode;
  locale: Locale;
  /** my role here: owner, staff (can edit) or viewer (read only) */
  role: MemberRole;
}

export type MemberRole = "owner" | "staff" | "viewer";
/** Owner and staff can add, pay and edit; viewers only look. */
export const canEditRole = (role: MemberRole | undefined) => role !== "viewer";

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
  /** due every month on this day (1-31), or null */
  repeat_day: number | null;
  /** remind this many days before the due date, or null for no reminder */
  remind_days: number | null;
  contact: { name: string; phone: string | null; email: string | null; photo_path?: string | null } | null;
}

export interface TxRow {
  id: string;
  kind: TransactionKind;
  amount: Minor;
  method: string | null;
  /** what "Other" was, e.g. "cheque" */
  method_detail: string | null;
  note: string | null;
  occurred_at: string;
  /** set on an undo entry: the entry it cancels */
  reverses: string | null;
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) {
    // A view-only member who still tries to change something gets a plain message instead of the database's.
    if (/row-level security|not allowed/i.test(res.error.message)) throw new Error("share.viewOnlyError");
    throw new Error(res.error.message);
  }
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
  const rows = check(await db.from("accounts").select("id, kind, name, currency, locale, account_members(role)").order("created_at")) as
    (Omit<AccountRow, "role"> & { account_members: { role: MemberRole }[] | null })[];
  return rows.map(({ account_members, ...a }) => ({ ...a, role: account_members?.[0]?.role ?? "owner" }));
}

// --- Sharing an account

export interface Person {
  user_id: string | null;
  email: string;
  role: MemberRole;
  is_me: boolean;
  /** set while the person hasn't signed in yet */
  invite_id: string | null;
}

export async function accountPeople(db: SupabaseClient, accountId: string): Promise<Person[]> {
  return check(await db.rpc("account_people", { p_account_id: accountId })) as Person[];
}

export type InviteResult = "invited" | "invited_new" | "updated";

/**
 * Invite someone by email. They get access only after they accept.
 * "invited": they use Dyonee and will see the invite; "invited_new": no account yet; "updated": already inside, role changed.
 */
export async function inviteMember(db: SupabaseClient, accountId: string, email: string, role: "staff" | "viewer"): Promise<InviteResult> {
  return check(await db.rpc("invite_member", { p_account_id: accountId, p_email: email, p_role: role })) as InviteResult;
}

/** Owner only: whether this exact email has a Dyonee account. */
export async function emailHasAccount(db: SupabaseClient, accountId: string, email: string): Promise<boolean> {
  return check(await db.rpc("email_has_account", { p_account_id: accountId, p_email: email })) as boolean;
}

/** People already in my other accounts, to suggest while typing. */
export async function myKnownPeople(db: SupabaseClient): Promise<string[]> {
  return ((check(await db.rpc("my_known_people")) ?? []) as { email: string }[]).map((r) => r.email);
}

export interface MyInvite { id: string; account_name: string; account_kind: AccountKind; role: "staff" | "viewer"; invited_by: string; created_at: string }

export async function myInvites(db: SupabaseClient): Promise<MyInvite[]> {
  return (check(await db.rpc("my_invites")) ?? []) as MyInvite[];
}

/** Accept (returns the account id) or decline an invite. */
export async function respondInvite(db: SupabaseClient, inviteId: string, accept: boolean): Promise<string | null> {
  return check(await db.rpc("respond_invite", { p_invite_id: inviteId, p_accept: accept })) as string | null;
}

export async function setMemberRole(db: SupabaseClient, accountId: string, userId: string, role: "staff" | "viewer") {
  check(await db.rpc("set_member_role", { p_account_id: accountId, p_user_id: userId, p_role: role }));
}

/** The owner removes someone, or a member leaves. */
export async function removeMember(db: SupabaseClient, accountId: string, userId: string) {
  check(await db.rpc("remove_member", { p_account_id: accountId, p_user_id: userId }));
}

export async function cancelInvite(db: SupabaseClient, inviteId: string) {
  check(await db.rpc("cancel_invite", { p_invite_id: inviteId }));
}

// --- Customer photos (private bucket, one folder per account)

export const PHOTO_BUCKET = "contact-photos";

/** Upload a photo for a customer and remember it. Returns the new path. */
export async function setContactPhoto(
  db: SupabaseClient, accountId: string, contactId: string, file: Blob | ArrayBuffer, contentType = "image/jpeg", oldPath?: string | null,
): Promise<string> {
  const path = `${accountId}/${contactId}-${Date.now()}.jpg`;
  const up = await db.storage.from(PHOTO_BUCKET).upload(path, file, { contentType, upsert: true });
  if (up.error) throw new Error(/row-level security|unauthorized/i.test(up.error.message) ? "share.viewOnlyError" : up.error.message);
  check(await db.from("contacts").update({ photo_path: path }).eq("id", contactId));
  if (oldPath) await db.storage.from(PHOTO_BUCKET).remove([oldPath]).then(() => null, () => null);
  return path;
}

export async function removeContactPhoto(db: SupabaseClient, contactId: string, path: string) {
  check(await db.from("contacts").update({ photo_path: null }).eq("id", contactId));
  await db.storage.from(PHOTO_BUCKET).remove([path]).then(() => null, () => null);
}

const photoCache = new Map<string, { url: string; until: number }>();

/** Short-lived links for photos, cached for most of their hour. */
export async function photoUrls(db: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const out: Record<string, string> = {};
  const need: string[] = [];
  for (const p of new Set(paths)) {
    const hit = photoCache.get(p);
    if (hit && hit.until > now) out[p] = hit.url;
    else need.push(p);
  }
  if (need.length) {
    const { data } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(need, 3600);
    for (const r of data ?? []) {
      if (r.signedUrl && r.path) { out[r.path] = r.signedUrl; photoCache.set(r.path, { url: r.signedUrl, until: now + 50 * 60_000 }); }
    }
  }
  return out;
}

export async function createAccount(db: SupabaseClient, kind: AccountKind, name: string, locale: Locale): Promise<string> {
  return check(await db.rpc("create_account", { p_kind: kind, p_name: name.trim(), p_locale: locale })) as string;
}

// --- Debts

export async function listDebts(db: SupabaseClient, accountId: string, status: DebtStatus = "open"): Promise<DebtRow[]> {
  const rows = check(
    await db
      .from("debt_balances")
      .select("id, account_id, contact_id, direction, title, currency, due_date, status, balance, created_at, repeat_day, remind_days, contact:contacts(name, phone, email, photo_path)")
      .eq("account_id", accountId)
      .eq("status", status)
      .order("due_date", { ascending: true, nullsFirst: false }),
  );
  return rows as unknown as DebtRow[];
}

export async function getDebt(db: SupabaseClient, debtId: string): Promise<{ debt: DebtRow; txs: TxRow[] }> {
  const [debt, txs] = await Promise.all([
    db
      .from("debt_balances")
      .select("id, account_id, contact_id, direction, title, currency, due_date, status, balance, created_at, repeat_day, remind_days, contact:contacts(name, phone, email, photo_path)")
      .eq("id", debtId)
      .single(),
    db.from("transactions").select("id, kind, amount, method, method_detail, note, occurred_at, reverses").eq("debt_id", debtId).order("occurred_at", { ascending: false }),
  ]);
  return { debt: check(debt) as unknown as DebtRow, txs: check(txs) as TxRow[] };
}

export interface NewDebt {
  accountId: string;
  contactName: string;
  contactPhone?: string;
  contactEmail?: string;
  direction: DebtDirection;
  title?: string;
  amount: Minor;
  dueDate?: string | null;
  /** reuse an existing contact instead of creating a new one */
  contactId?: string | null;
  repeatDay?: number | null;
  remindDays?: number | null;
  /** ILS when left out */
  currency?: CurrencyCode;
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
      p_contact_id: d.contactId ?? null,
      p_repeat_day: d.repeatDay ?? null,
      p_remind_days: d.remindDays ?? null,
      p_contact_email: d.contactEmail ?? null,
      p_currency: d.currency ?? DEFAULT_CURRENCY,
    }),
  ) as string;
}

export type PaymentMethod = "cash" | "card" | "bank" | "bit" | "paybox" | "paypal" | "other";
export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "bank", "bit", "paybox", "paypal", "other"];

export async function recordPayment(
  db: SupabaseClient, debtId: string, amount: Minor, method: PaymentMethod = "cash", note?: string, methodDetail?: string,
): Promise<Minor> {
  return check(await db.rpc("record_payment", {
    p_debt_id: debtId, p_amount: amount, p_method: method, p_note: note ?? null, p_method_detail: method === "other" ? methodDetail ?? null : null,
  })) as Minor;
}

/** Totals for the home card and dashboard. */
export function summarize(debts: { balance: Minor; due_date: string | null; status: string }[], today = new Date()) {
  const todayIso = localIsoDate(today);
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
  /** the currency of the debt it belongs to */
  currency: CurrencyCode;
}

/** Transactions of one account since a date, for the insights charts. */
export async function listAccountTransactions(db: SupabaseClient, accountId: string, sinceIso: string): Promise<AccountTxRow[]> {
  const rows = check(
    await db
      .from("transactions")
      .select("kind, amount, occurred_at, debt:debts!inner(account_id, currency)")
      .eq("debt.account_id", accountId)
      .gte("occurred_at", sinceIso)
      .order("occurred_at"),
  ) as unknown as (Omit<AccountTxRow, "currency"> & { debt: { currency: CurrencyCode } | null })[];
  return rows.map(({ kind, amount, occurred_at, debt }) => ({ kind, amount, occurred_at, currency: debt?.currency ?? DEFAULT_CURRENCY }));
}

/** Save this device's push token so the server can send notifications. If someone else used this phone before, it becomes mine. */
export async function saveDevice(db: SupabaseClient, pushToken: string, platform: "ios" | "android" | "web", locale: Locale) {
  const { error } = await db.rpc("register_device", { p_token: pushToken, p_platform: platform, p_locale: locale });
  if (error) throw new Error(error.message);
}

/** Stop notifications to this device, before signing out, so the next person on the phone doesn't get mine. */
export async function forgetDevice(db: SupabaseClient, pushToken: string) {
  await db.from("devices").delete().eq("push_token", pushToken);
}

/** Today's date as "YYYY-MM-DD" in the person's own time zone (not UTC). */
export function localIsoDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Money added and paid on one debt, for the progress bar. Undone entries and their undos are left out,
 * so an undone charge is not counted as paid.
 */
export function debtProgress(txs: Pick<TxRow, "id" | "kind" | "amount" | "reverses">[], balance: Minor) {
  const undone = new Set(txs.filter((x) => x.reverses).map((x) => x.reverses!));
  const charged = txs.filter((x) => x.kind === "charge" && !undone.has(x.id)).reduce((s, x) => s + x.amount, 0);
  const paid = Math.max(0, charged - balance);
  return { charged, paid, pct: charged > 0 ? Math.min(100, Math.round((paid / charged) * 100)) : 0 };
}

// --- Email + password and Google sign-in

export async function signUpWithPassword(db: SupabaseClient, email: string, password: string, redirectTo?: string) {
  const { data, error } = await db.auth.signUp({ email: email.trim(), password, options: redirectTo ? { emailRedirectTo: redirectTo } : undefined });
  if (error) throw new Error(error.message);
  /** false when Supabase wants the email confirmed first */
  return { signedIn: !!data.session };
}

export async function signInWithPassword(db: SupabaseClient, email: string, password: string) {
  const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);
}

export async function sendPasswordReset(db: SupabaseClient, email: string, redirectTo: string) {
  const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw new Error(error.message);
}

export async function updatePassword(db: SupabaseClient, password: string) {
  const { error } = await db.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

/**
 * Google sign-in. On the web it redirects the page. On the phone pass skipBrowserRedirect
 * and open the returned url in an auth browser session.
 */
export async function signInWithGoogle(db: SupabaseClient, redirectTo: string, skipBrowserRedirect = false): Promise<string | null> {
  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect, queryParams: { prompt: "select_account" } },
  });
  if (error) throw new Error(error.message);
  return data.url ?? null;
}

// --- More debt actions

export async function addCharge(db: SupabaseClient, debtId: string, amount: Minor, note?: string): Promise<Minor> {
  return check(await db.rpc("add_charge", { p_debt_id: debtId, p_amount: amount, p_note: note ?? null })) as Minor;
}

export async function updateDebt(
  db: SupabaseClient,
  debtId: string,
  fields: {
    title: string; dueDate: string | null; contactName: string; contactPhone: string; contactEmail?: string;
    repeatDay: number | null; remindDays: number | null; currency?: CurrencyCode;
  },
) {
  check(await db.rpc("update_debt", {
    p_debt_id: debtId, p_title: fields.title, p_due_date: fields.dueDate || null,
    p_contact_name: fields.contactName, p_contact_phone: fields.contactPhone,
    p_repeat_day: fields.repeatDay, p_remind_days: fields.remindDays, p_contact_email: fields.contactEmail ?? null,
    p_currency: fields.currency ?? null,
  }));
}

/**
 * Undo a history entry. Nothing is deleted: a new entry cancels it, so both stay in the history.
 * Throws an Error whose message is an i18n key when the undo is not allowed.
 */
export async function undoTransaction(db: SupabaseClient, txId: string): Promise<Minor> {
  const res = await db.rpc("undo_transaction", { p_tx_id: txId });
  if (res.error) {
    const m = res.error.message;
    throw new Error(m.includes("undo_negative") ? "tx.undoNegative" : m.includes("already_undone") ? "tx.undone" : m);
  }
  return res.data as Minor;
}

/** Days left until the due date, when the debt's reminder window has started; otherwise null. */
export function reminderDaysLeft(d: Pick<DebtRow, "due_date" | "remind_days" | "status" | "balance">, today = new Date()): number | null {
  if (d.remind_days == null || !d.due_date || d.status !== "open" || d.balance <= 0) return null;
  const todayIso = localIsoDate(today);
  const left = Math.round((Date.parse(d.due_date) - Date.parse(todayIso)) / 86_400_000);
  return left >= 0 && left <= d.remind_days ? left : null;
}

export const REMIND_OPTIONS = [0, 1, 2, 3, 5, 7, 14] as const;

export async function deleteDebt(db: SupabaseClient, debtId: string) {
  check(await db.from("debts").delete().eq("id", debtId));
}

/** Remove a customer together with all of their debts and history. */
export async function deleteContact(db: SupabaseClient, contactId: string) {
  check(await db.from("contacts").delete().eq("id", contactId));
}

/** Remove a whole account with its customers, debts and history (owner only). */
export async function deleteAccount(db: SupabaseClient, accountId: string) {
  check(await db.rpc("delete_account", { p_account_id: accountId }));
}

export async function updateAccount(db: SupabaseClient, accountId: string, fields: Partial<Pick<AccountRow, "name" | "currency" | "locale">>) {
  check(await db.from("accounts").update(fields).eq("id", accountId));
}

/** Open and paid debts together, newest activity first. */
export async function listAllDebts(db: SupabaseClient, accountId: string): Promise<DebtRow[]> {
  const rows = check(
    await db
      .from("debt_balances")
      .select("id, account_id, contact_id, direction, title, currency, due_date, status, balance, created_at, repeat_day, remind_days, contact:contacts(name, phone, email, photo_path)")
      .eq("account_id", accountId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false }),
  );
  return rows as unknown as DebtRow[];
}

// --- Password rule: at least 8 characters, with a letter and a number.

export const PASSWORD_RULES = ["length", "letter", "number"] as const;
export type PasswordRule = (typeof PASSWORD_RULES)[number];

export function passwordChecks(pw: string): Record<PasswordRule, boolean> {
  return { length: pw.length >= 8, letter: /\p{L}/u.test(pw), number: /\d/.test(pw) };
}

export function isPasswordOk(pw: string): boolean {
  return Object.values(passwordChecks(pw)).every(Boolean);
}

// --- Admin (only works for users in the admins table; the database checks it)

export interface AdminUserRow {
  id: string;
  email: string;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
  confirmed: boolean;
  suspended: boolean;
  is_admin: boolean;
  accounts: number;
  customers: number;
  debts: number;
  open_debts: number;
}

export async function isAdmin(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.rpc("is_admin");
  return !error && data === true;
}

export async function adminListUsers(db: SupabaseClient): Promise<AdminUserRow[]> {
  return check(await db.rpc("admin_users")) as AdminUserRow[];
}

export async function adminSetSuspended(db: SupabaseClient, userId: string, suspended: boolean) {
  check(await db.rpc("admin_set_suspended", { p_user: userId, p_suspended: suspended }));
}

export async function adminDeleteUser(db: SupabaseClient, userId: string) {
  check(await db.rpc("admin_delete_user", { p_user: userId }));
}

export interface AdminAccountRow {
  id: string;
  kind: AccountKind;
  name: string;
  currency: CurrencyCode;
  created_at: string;
  /** owners' emails, comma separated */
  owner_emails: string;
  members: number;
  invites: number;
  customers: number;
  debts: number;
  open_debts: number;
}

export interface AdminPerson {
  user_id: string | null;
  email: string;
  role: MemberRole;
  /** set for an invite that hasn't been accepted yet */
  invite_id: string | null;
  created_at: string | null;
}

export interface AdminDebtRow {
  id: string;
  contact_name: string;
  contact_phone: string | null;
  direction: DebtDirection;
  title: string;
  currency: CurrencyCode;
  due_date: string | null;
  status: DebtStatus;
  balance: Minor;
  created_at: string;
}

export interface AdminContactRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  debts: number;
  created_at: string;
}

export interface AdminUserAccount { id: string; kind: AccountKind; name: string; role: MemberRole }
export interface AdminUserInvite { id: string; account_id: string; account_name: string; role: MemberRole; created_at: string }

export async function adminListAccounts(db: SupabaseClient): Promise<AdminAccountRow[]> {
  return check(await db.rpc("admin_accounts")) as AdminAccountRow[];
}

export async function adminAccountPeople(db: SupabaseClient, accountId: string): Promise<AdminPerson[]> {
  return check(await db.rpc("admin_account_people", { p_account: accountId })) as AdminPerson[];
}

export async function adminAccountDebts(db: SupabaseClient, accountId: string): Promise<AdminDebtRow[]> {
  const rows = check(await db.rpc("admin_account_debts", { p_account: accountId })) as AdminDebtRow[];
  return rows.map((r) => ({ ...r, balance: Number(r.balance) }));
}

export async function adminAccountContacts(db: SupabaseClient, accountId: string): Promise<AdminContactRow[]> {
  return check(await db.rpc("admin_account_contacts", { p_account: accountId })) as AdminContactRow[];
}

export async function adminUserAccounts(db: SupabaseClient, userId: string): Promise<AdminUserAccount[]> {
  return check(await db.rpc("admin_user_accounts", { p_user: userId })) as AdminUserAccount[];
}

export async function adminUserInvites(db: SupabaseClient, userId: string): Promise<AdminUserInvite[]> {
  return check(await db.rpc("admin_user_invites", { p_user: userId })) as AdminUserInvite[];
}

/** Adds the person right away. "invited_new" when nobody uses that email yet (an invite waits for them). */
export async function adminAddMember(db: SupabaseClient, accountId: string, email: string, role: MemberRole): Promise<"added" | "updated" | "invited_new"> {
  return check(await db.rpc("admin_add_member", { p_account: accountId, p_email: email, p_role: role })) as "added" | "updated" | "invited_new";
}

export async function adminSetMemberRole(db: SupabaseClient, accountId: string, userId: string, role: MemberRole) {
  check(await db.rpc("admin_set_member_role", { p_account: accountId, p_user: userId, p_role: role }));
}

export async function adminRemoveMember(db: SupabaseClient, accountId: string, userId: string) {
  check(await db.rpc("admin_remove_member", { p_account: accountId, p_user: userId }));
}

export async function adminCancelInvite(db: SupabaseClient, inviteId: string) {
  check(await db.rpc("admin_cancel_invite", { p_invite: inviteId }));
}

export async function adminRenameAccount(db: SupabaseClient, accountId: string, name: string) {
  check(await db.rpc("admin_rename_account", { p_account: accountId, p_name: name }));
}

export async function adminDeleteAccount(db: SupabaseClient, accountId: string) {
  check(await db.rpc("admin_delete_account", { p_account: accountId }));
}

export async function adminDeleteDebt(db: SupabaseClient, debtId: string) {
  check(await db.rpc("admin_delete_debt", { p_debt: debtId }));
}

export async function adminUpdateUserEmail(db: SupabaseClient, userId: string, email: string) {
  check(await db.rpc("admin_update_user_email", { p_user: userId, p_email: email }));
}

export async function adminConfirmEmail(db: SupabaseClient, userId: string) {
  check(await db.rpc("admin_confirm_email", { p_user: userId }));
}

export async function adminSignOutUser(db: SupabaseClient, userId: string) {
  check(await db.rpc("admin_sign_out_user", { p_user: userId }));
}

/** True when the signed-in user was suspended by the admin. The database also blocks all their data. */
export async function isSuspended(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.rpc("is_suspended");
  return !error && data === true;
}

/** Sign-in error text from Supabase turned into a message key, when we have a friendlier one. */
export type AuthErrorKey = "auth.notConfirmed" | "auth.suspended" | "auth.badLogin" | "auth.linkExpired" | "auth.alreadyRegistered" | "auth.samePassword" | "auth.tooMany";
/** Turns Supabase's English auth errors into a message key, so people see them in their own language. */
export function authErrorKey(message: string): AuthErrorKey | null {
  if (/not confirmed/i.test(message)) return "auth.notConfirmed";
  if (/banned|suspended/i.test(message)) return "auth.suspended";
  if (/invalid login credentials/i.test(message)) return "auth.badLogin";
  if (/session missing|expired|invalid.*(token|link)/i.test(message)) return "auth.linkExpired";
  if (/already (registered|been registered)|already exists/i.test(message)) return "auth.alreadyRegistered";
  if (/should be different/i.test(message)) return "auth.samePassword";
  if (/rate limit|too many|security purposes/i.test(message)) return "auth.tooMany";
  return null;
}

/** Payment method as shown in history: "Other" shows what was typed, when there is something. */
export function methodLabelKey(method: string | null): `method.${PaymentMethod}` | null {
  return method && (PAYMENT_METHODS as string[]).includes(method) ? (`method.${method}` as `method.${PaymentMethod}`) : null;
}
