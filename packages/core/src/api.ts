import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText, t } from "./i18n/index.ts";
import { isOffline } from "./net.ts";
import { latinDigits, newId } from "./text.ts";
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
  /** who recorded it, and when it was typed in (occurred_at is the day it happened) */
  created_by?: string | null;
  recorded_at?: string;
}

type Answer<T> = { data: T; error: { message: string; code?: string } | null };

function check<T>(res: Answer<T>): T {
  if (res.error) {
    const m = res.error.message;
    if (isOffline(m)) throw new Error("common.offline");
    // A view-only member who still tries to change something gets a plain message instead of the database's.
    if (/row-level security|not allowed|permission denied/i.test(m)) throw new Error("share.viewOnlyError");
    throw new Error(m);
  }
  return res.data;
}

/** Supabase answers with at most 1,000 rows at a time and says nothing about the rest, so long lists are fetched in parts. */
const PAGE = 1000;
export async function fetchAll<T>(part: (from: number, to: number) => PromiseLike<Answer<unknown>>, /** what has arrived so far, while more follows */ onPart?: (rows: T[]) => void): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const got = check(await part(rows.length, rows.length + PAGE - 1)) as T[];
    rows.push(...got);
    if (got.length < PAGE) return rows;
    onPart?.([...rows]);
  }
}

/** The database doesn't have this function (or this form of it) yet: its newest migrations were not applied. */
const isMissing = (error: { code?: string } | null) => error?.code === "PGRST202";

/**
 * A save that carries its own key, so sending it twice saves it once. A database without the newest migrations doesn't know
 * the key yet; there it is saved the old way, except when a past date was picked, which it would quietly get wrong.
 */
async function saveOnce<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>, extra: { p_key: string; p_at: string | null }): Promise<T> {
  let res = await db.rpc(fn, { ...args, ...extra });
  if (isMissing(res.error) && !extra.p_at) res = await db.rpc(fn, args);
  if (isMissing(res.error)) throw new Error("common.needsUpdate");
  return check(res) as T;
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await db.rpc(fn, args);
  if (isMissing(res.error)) throw new Error("common.needsUpdate");
  return check(res) as T;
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
  return rows.map(({ account_members, ...a }) => ({ ...a, role: account_members?.[0]?.role ?? "viewer" }));
}

// --- Sharing an account

export interface Person {
  user_id: string | null;
  email: string;
  role: MemberRole;
  is_me: boolean;
  /** set while the person hasn't accepted yet */
  invite_id: string | null;
  /** the invite's code, only for the owner */
  code?: string | null;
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

export interface MyInvite {
  id: string; account_name: string; account_kind: AccountKind; role: "staff" | "viewer"; invited_by: string; created_at: string;
  /** my address isn't proven (no Google, no confirmation email), so accepting needs the code from the link I was sent */
  needs_code?: boolean;
}

export async function myInvites(db: SupabaseClient): Promise<MyInvite[]> {
  return (check(await db.rpc("my_invites")) ?? []) as MyInvite[];
}

/** Accept or decline an invite; returns the account id. Throws "inv.wrongCode" when the code isn't the invite's. */
export async function respondInvite(db: SupabaseClient, inviteId: string, accept: boolean, code?: string): Promise<string | null> {
  const id = check(await db.rpc("respond_invite", { p_invite_id: inviteId, p_accept: accept, ...(code ? { p_code: code } : {}) })) as string | null;
  if (!id && (accept || code)) throw new Error("inv.wrongCode");
  return id;
}

/** "K7QM-4TXD": an invite's code the way it is shown and read out. */
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
/** The address an invited person opens. The code in it proves that the owner sent it. */
export const inviteUrl = (site: string, locale: Locale, code: string | null | undefined) => `${site}/${locale}/dashboard${code ? `?invite=${code}` : ""}`;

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

const DEBT_COLUMNS = "id, account_id, contact_id, direction, title, currency, due_date, status, balance, created_at, repeat_day, remind_days, contact:contacts(name, phone, email, photo_path)";

/** Phone numbers saved from an Arabic keyboard (٠٥٠…) show as 050…, like every other number. */
const plainPhone = (d: DebtRow): DebtRow => (d.contact?.phone ? { ...d, contact: { ...d.contact, phone: latinDigits(d.contact.phone) } } : d);

export async function getDebt(db: SupabaseClient, debtId: string): Promise<{ debt: DebtRow; txs: TxRow[] }> {
  const [debt, txs] = await Promise.all([
    db.from("debt_balances").select(DEBT_COLUMNS).eq("id", debtId).maybeSingle(),
    fetchAll<TxRow>((from, to) => db.from("transactions").select("*").eq("debt_id", debtId).order("occurred_at", { ascending: false }).order("id").range(from, to)),
  ]);
  const row = check(debt) as unknown as DebtRow | null;
  if (!row) throw new Error("debt.gone");
  return { debt: plainPhone(row), txs };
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

/** The two things every money save can carry: its key (see onceKey) and the day it happened, when that wasn't now. */
export interface SaveInfo { key?: string; at?: string | null }
const saveInfo = (s?: SaveInfo) => ({ p_key: s?.key ?? newId(), p_at: s?.at ?? null });

export async function addDebt(db: SupabaseClient, d: NewDebt, save?: SaveInfo): Promise<string> {
  return saveOnce<string>(db, "add_debt", {
    p_account_id: d.accountId,
    p_contact_name: d.contactName,
    p_contact_phone: d.contactPhone == null ? null : latinDigits(d.contactPhone),
    p_direction: d.direction,
    p_title: d.title ?? "",
    p_amount: d.amount,
    p_due_date: d.dueDate || null,
    p_contact_id: d.contactId ?? null,
    p_repeat_day: d.repeatDay ?? null,
    p_remind_days: d.remindDays ?? null,
    p_contact_email: d.contactEmail ?? null,
    p_currency: d.currency ?? DEFAULT_CURRENCY,
  }, saveInfo(save));
}

export type PaymentMethod = "cash" | "card" | "bank" | "bit" | "paybox" | "paypal" | "other";
export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "bank", "bit", "paybox", "paypal", "other"];

export async function recordPayment(
  db: SupabaseClient, debtId: string, amount: Minor, method: PaymentMethod = "cash", note?: string, methodDetail?: string, save?: SaveInfo,
): Promise<Minor> {
  return saveOnce<Minor>(db, "record_payment", {
    p_debt_id: debtId, p_amount: amount, p_method: method, p_note: note ?? null, p_method_detail: method === "other" ? methodDetail ?? null : null,
  }, saveInfo(save));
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
    if (d.balance > 0 && d.due_date && d.due_date < todayIso) {
      overdue += d.balance;
      overdueCount += 1;
    }
  }
  return { total, overdue, overdueCount, open: debts.filter((d) => d.status === "open").length };
}

export interface AccountTxRow {
  /** missing in copies saved on a device by an older version */
  id?: string;
  /** set on an undo entry: the entry it cancels */
  reverses?: string | null;
  kind: TransactionKind;
  amount: Minor;
  occurred_at: string;
  /** the currency of the debt it belongs to */
  currency: CurrencyCode;
}

/** Transactions of one account since a date, for the insights charts. */
export async function listAccountTransactions(db: SupabaseClient, accountId: string, sinceIso: string): Promise<AccountTxRow[]> {
  const rows = await fetchAll<Omit<AccountTxRow, "currency"> & { debt: { currency: CurrencyCode } | null }>((from, to) => db
    .from("transactions")
    .select("id, kind, amount, occurred_at, reverses, debt:debts!inner(account_id, currency)")
    .eq("debt.account_id", accountId)
    .gte("occurred_at", sinceIso)
    .order("occurred_at").order("id")
    .range(from, to));
  return rows.map(({ debt, ...x }) => ({ ...x, currency: debt?.currency ?? DEFAULT_CURRENCY }));
}

/** One entry of an account, with whose it is. */
export interface HistoryRow extends TxRow {
  debt_id: string;
  debt: { contact_id: string; title: string; currency: CurrencyCode; contact: { name: string; phone: string | null; photo_path: string | null } | null };
}

/** What has arrived of a history: its entries, newest first, and the ids of the ones that were undone. */
export interface HistoryData { rows: HistoryRow[]; undone: string[]; complete: boolean }

/**
 * Every entry of all customers of an account. An undo is an entry too, and it marks the one it took back.
 * A long history comes in parts, so the newest entries can be shown while the older ones follow.
 */
export async function listHistory(db: SupabaseClient, accountId: string, onPart?: (part: HistoryData) => void): Promise<HistoryData> {
  const undos = fetchAll<{ reverses: string }>((from, to) => db.from("transactions").select("id, reverses, debt:debts!inner(account_id)")
    .eq("debt.account_id", accountId).not("reverses", "is", null).order("id").range(from, to)).then((all) => all.map((u) => u.reverses));
  const entries = fetchAll<HistoryRow>((from, to) => db.from("transactions")
    .select("id, debt_id, kind, amount, method, method_detail, note, occurred_at, recorded_at, created_by, reverses, debt:debts!inner(account_id, contact_id, title, currency, contact:contacts(name, phone, photo_path))")
    .eq("debt.account_id", accountId).order("occurred_at", { ascending: false }).order("id").range(from, to),
  // Not before we know which ones were undone, or those would look valid for a moment.
  (rows) => void undos.then((undone) => onPart?.({ rows, undone, complete: false }), () => null));
  const [rows, undone] = await Promise.all([entries, undos]);
  return { rows, undone, complete: true };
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

/** The day before a "YYYY-MM-DD" date. */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return localIsoDate(new Date(y!, m! - 1, d! - 1));
}

/** Whether this is a real "YYYY-MM-DD" date: 2027-02-31 isn't. */
export function isRealDate(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return !!m && localIsoDate(new Date(+m[1]!, +m[2]! - 1, +m[3]!)) === day;
}

/** Calendar days since a moment, in the person's own time zone: 0 is today, 1 is yesterday. */
export function daysAgo(iso: string, now = new Date()): number {
  const d = new Date(iso);
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86_400_000);
}

/**
 * The moment to save for the day a person picked: null for today (the database uses the exact time), noon for an earlier
 * day. Throws a message key for a day that isn't real or hasn't come yet.
 */
export function momentOf(day: string, now = new Date()): string | null {
  const today = localIsoDate(now);
  if (day === today) return null;
  if (!isRealDate(day)) throw new Error("common.invalidDate");
  if (day > today || day < "2000-01-01") throw new Error("tx.badDate");
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12).toISOString();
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

/** Google sign-in on Android: the phone's account picker gives the ID token, so no browser is needed. */
export async function signInWithGoogleToken(db: SupabaseClient, idToken: string, nonce: string): Promise<void> {
  const { error } = await db.auth.signInWithIdToken({ provider: "google", token: idToken, nonce });
  if (error) throw new Error(error.message);
}

// --- More debt actions

export async function addCharge(db: SupabaseClient, debtId: string, amount: Minor, note?: string, save?: SaveInfo): Promise<Minor> {
  return saveOnce<Minor>(db, "add_charge", { p_debt_id: debtId, p_amount: amount, p_note: note ?? null }, saveInfo(save));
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
    p_contact_name: fields.contactName, p_contact_phone: latinDigits(fields.contactPhone),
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
  if (res.error?.message.includes("already_undone")) throw new Error("tx.undone");
  return check(res) as Minor;
}

/** Days left until the due date, when the debt's reminder window has started; otherwise null. */
export function reminderDaysLeft(d: Pick<DebtRow, "due_date" | "remind_days" | "status" | "balance">, today = new Date()): number | null {
  if (d.remind_days == null || !d.due_date || d.status !== "open" || d.balance <= 0) return null;
  const todayIso = localIsoDate(today);
  const left = Math.round((Date.parse(d.due_date) - Date.parse(todayIso)) / 86_400_000);
  return left >= 0 && left <= d.remind_days ? left : null;
}

export const REMIND_OPTIONS = [0, 1, 2, 3, 5, 7, 14] as const;

// --- Trash: deleting moves there, and for 30 days everything can be put back

export const TRASH_DAYS = 30;

export interface TrashRow {
  kind: "customer" | "debt";
  id: string;
  /** the customer's name, also for a debt */
  name: string;
  title: string;
  /** null for a customer, whose debts can be in several currencies */
  currency: CurrencyCode | null;
  balance: Minor | null;
  /** how many debts come back with it */
  debts: number;
  deleted_at: string;
  deleted_by: string | null;
}

export async function listTrash(db: SupabaseClient, accountId: string): Promise<TrashRow[]> {
  return call<TrashRow[]>(db, "list_trash", { p_account_id: accountId });
}

export async function restoreFromTrash(db: SupabaseClient, row: Pick<TrashRow, "kind" | "id">) {
  await call(db, row.kind === "debt" ? "restore_debt" : "restore_contact", row.kind === "debt" ? { p_debt_id: row.id } : { p_contact_id: row.id });
}

/** Owner only: remove everything in the trash for good, right now. */
export async function emptyTrash(db: SupabaseClient, accountId: string) {
  await call(db, "empty_trash", { p_account_id: accountId });
}

/** Whole days until something in the trash is removed for good. */
export function trashDaysLeft(deletedAt: string, now = new Date()): number {
  return Math.max(0, Math.ceil((Date.parse(deletedAt) + TRASH_DAYS * 86_400_000 - now.getTime()) / 86_400_000));
}

// --- Activity: who did what

export type ActivityAction = "charge" | "payment" | "undo" | "debt_deleted" | "debt_restored" | "customer_deleted" | "customer_restored" | "trash_emptied" | "edited" | "joined" | "left" | "role";
export type EditedField = "name" | "phone" | "email" | "title" | "currency" | "due" | "remind";

export interface ActivityRow {
  at: string;
  /** the person's email, or null when they no longer use Dyonee */
  who: string | null;
  is_me: boolean;
  action: ActivityAction;
  /** the customer's name, or the email of the member it is about */
  subject: string;
  amount: Minor | null;
  currency: CurrencyCode | null;
  details: { note?: string; method?: string; undoOf?: TransactionKind; on?: string; fields?: EditedField[]; oldName?: string; oldDue?: string; newDue?: string; role?: MemberRole; title?: string; debts?: number };
  /** set while the debt can still be opened */
  debt_id: string | null;
}

/** Everything that happened in an account, newest first. Pass the last row's time to get older ones. */
export async function accountActivity(db: SupabaseClient, accountId: string, before?: string, limit = 50): Promise<ActivityRow[]> {
  return call<ActivityRow[]>(db, "account_activity", { p_account_id: accountId, p_before: before ?? null, p_limit: limit });
}

// --- When a customer was last reminded

/** Remember that a reminder was sent by WhatsApp or SMS, once the person said so. Never gets in the way: a failure is ignored. */
export async function logReminder(db: SupabaseClient, debtId: string, channel: "whatsapp" | "sms") {
  await db.rpc("log_reminder", { p_debt_id: debtId, p_channel: channel }).then(() => null, () => null);
}

/** The last reminder of each debt in the past 60 days. */
export async function lastReminders(db: SupabaseClient, accountId: string): Promise<Record<string, string>> {
  const rows = await fetchAll<{ debt_id: string; sent_at: string }>((from, to) => db.from("reminders").select("debt_id, sent_at, debt:debts!inner(account_id)")
    .eq("debt.account_id", accountId).in("channel", ["sms", "whatsapp"]).gte("sent_at", new Date(Date.now() - 60 * 86_400_000).toISOString())
    .order("sent_at").order("id").range(from, to));
  return Object.fromEntries(rows.map((r) => [r.debt_id, r.sent_at]));
}

/** Remove a whole account with its customers, debts and history (owner only). */
export async function deleteAccount(db: SupabaseClient, accountId: string) {
  // The customers' photos are files, which the database can't remove. They go first, while I'm still allowed to.
  await removePhotos(db, accountId).catch(() => null);
  check(await db.rpc("delete_account", { p_account_id: accountId }));
}

async function removePhotos(db: SupabaseClient, accountId: string) {
  for (;;) {
    const { data } = await db.storage.from(PHOTO_BUCKET).list(accountId, { limit: 100 });
    if (!data?.length) return;
    const { error } = await db.storage.from(PHOTO_BUCKET).remove(data.map((f) => `${accountId}/${f.name}`));
    if (error || data.length < 100) return;
  }
}

export async function updateAccount(db: SupabaseClient, accountId: string, fields: Partial<Pick<AccountRow, "name" | "currency" | "locale">>) {
  check(await db.from("accounts").update(fields).eq("id", accountId));
}

/** Open and paid debts together, newest first. */
export async function listAllDebts(db: SupabaseClient, accountId: string): Promise<DebtRow[]> {
  const rows = await fetchAll<DebtRow>((from, to) => db.from("debt_balances").select(DEBT_COLUMNS).eq("account_id", accountId).neq("status", "cancelled")
    .order("created_at", { ascending: false }).order("id").range(from, to));
  return rows.map(plainPhone);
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
  return fetchAll<AdminUserRow>((from, to) => db.rpc("admin_users").range(from, to));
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
  return fetchAll<AdminAccountRow>((from, to) => db.rpc("admin_accounts").range(from, to));
}

export async function adminAccountPeople(db: SupabaseClient, accountId: string): Promise<AdminPerson[]> {
  return check(await db.rpc("admin_account_people", { p_account: accountId })) as AdminPerson[];
}

export async function adminAccountDebts(db: SupabaseClient, accountId: string): Promise<AdminDebtRow[]> {
  const rows = await fetchAll<AdminDebtRow>((from, to) => db.rpc("admin_account_debts", { p_account: accountId }).range(from, to));
  return rows.map((r) => ({ ...r, balance: Number(r.balance) }));
}

export async function adminAccountContacts(db: SupabaseClient, accountId: string): Promise<AdminContactRow[]> {
  return fetchAll<AdminContactRow>((from, to) => db.rpc("admin_account_contacts", { p_account: accountId }).range(from, to));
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
export type AuthErrorKey = "auth.notConfirmed" | "auth.suspended" | "auth.badLogin" | "auth.linkExpired" | "auth.alreadyRegistered" | "auth.samePassword" | "auth.tooMany" | "auth.passwordLeaked" | "auth.passwordWeak";
/** Turns Supabase's English auth errors into a message key, so people see them in their own language. */
export function authErrorKey(message: string): AuthErrorKey | null {
  if (/not confirmed/i.test(message)) return "auth.notConfirmed";
  if (/banned|suspended/i.test(message)) return "auth.suspended";
  if (/invalid login credentials/i.test(message)) return "auth.badLogin";
  if (/session missing|expired|invalid.*(token|link)/i.test(message)) return "auth.linkExpired";
  if (/already (registered|been registered)|already exists/i.test(message)) return "auth.alreadyRegistered";
  if (/should be different/i.test(message)) return "auth.samePassword";
  // Only when leaked-password protection is on in Supabase.
  if (/known to be weak/i.test(message)) return "auth.passwordLeaked";
  if (/password should (be at least|contain)/i.test(message)) return "auth.passwordWeak";
  if (/rate limit|too many|security purposes/i.test(message)) return "auth.tooMany";
  return null;
}

/**
 * What to show for a sign-in problem. Text we don't know is never shown as it is: part of it can come from the address
 * bar, where anyone who makes a link could have written it.
 */
export function authErrorText(locale: Locale, e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  const k = authErrorKey(m);
  return k ? t(locale, k) : errorText(locale, e);
}

/** Payment method as shown in history: "Other" shows what was typed, when there is something. */
export function methodLabelKey(method: string | null): `method.${PaymentMethod}` | null {
  return method && (PAYMENT_METHODS as string[]).includes(method) ? (`method.${method}` as `method.${PaymentMethod}`) : null;
}
