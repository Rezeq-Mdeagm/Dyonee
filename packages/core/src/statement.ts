import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "./brand.ts";
import { t } from "./i18n/index.ts";
import type { CurrencyCode, Locale, Minor, TransactionKind } from "./types.ts";

/** The live statement: a private link that shows one customer their balance and history, with no sign-up. */

export interface PublicStatement {
  account: string;
  customer: string;
  debts: {
    title: string;
    currency: CurrencyCode;
    due_date: string | null;
    balance: Minor;
    entries: { kind: TransactionKind; amount: Minor; note: string | null; at: string }[];
  }[];
}

export function statementUrl(locale: Locale, token: string): string {
  return `${SITE_URL}/${locale}/s/${token}`;
}

function fail(message: string): never {
  throw new Error(/not allowed/i.test(message) ? "share.viewOnlyError" : message);
}

/** The customer's link token, or null when they have no link. */
export async function getStatementLink(db: SupabaseClient, contactId: string): Promise<string | null> {
  const { data, error } = await db.rpc("statement_link", { p_contact_id: contactId });
  if (error) fail(error.message);
  return (data as string | null) ?? null;
}

/** Make the customer's link (or return the one they already have). */
export async function createStatementLink(db: SupabaseClient, contactId: string): Promise<string> {
  const { data, error } = await db.rpc("statement_link", { p_contact_id: contactId, p_create: true });
  if (error) fail(error.message);
  return data as string;
}

/** The old link stops working for good. A new one gets a new address. */
export async function stopStatementLink(db: SupabaseClient, contactId: string): Promise<void> {
  const { error } = await db.rpc("stop_statement_link", { p_contact_id: contactId });
  if (error) fail(error.message);
}

/** What the customer sees. Works without signing in. Null when the link is wrong or was turned off. */
export async function getPublicStatement(db: SupabaseClient, token: string): Promise<PublicStatement | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const { data, error } = await db.rpc("public_statement", { p_token: token });
  if (error) throw new Error(error.message);
  return (data as PublicStatement | null) ?? null;
}

/** Adds the live statement link under a WhatsApp or SMS message, when the customer has one. */
export function withStatementLink(locale: Locale, message: string, token: string | null): string {
  return token ? `${message}\n\n${t(locale, "live.inMessage", { url: statementUrl(locale, token) })}` : message;
}

/** A WhatsApp link that asks the person to choose who gets the message. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** The "tell a friend" message, in the sender's language. */
export function inviteFriendText(locale: Locale): string {
  return t(locale, "friend.message", { url: `${SITE_URL}/${locale}` });
}
