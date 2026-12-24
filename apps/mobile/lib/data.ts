import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Alert, Linking } from "react-native";
import { accountPeople, errorText, lastReminders, listAccountTransactions, listAllDebts, listHistory, logReminder, formatMoney, reminderOrPick, t, type AccountRow, type AccountTxRow, type DebtRow, type HistoryData, type Locale } from "@dyonee/core";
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
export function clearData() { history = null; entries.clear(); latest.clear(); loading.clear(); listeners.forEach((fn) => fn()); }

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

/** The ready message to a customer who owes something, in WhatsApp and as SMS. */
export const reminderFor = (locale: Locale, account: AccountRow, d: DebtRow) =>
  reminderOrPick(d.contact?.phone, t(locale, "reminder.message", { name: d.contact?.name ?? "", from: account.name, amount: formatMoney(d.balance, d.currency, locale) }));

/** From a list: ask how to remind this customer, then open it. */
export function askRemind(locale: Locale, account: AccountRow, d: DebtRow) {
  const links = reminderFor(locale, account, d), name = d.contact?.name ?? "";
  const send = (channel: "whatsapp" | "sms") => ({ text: t(locale, `reminder.${channel}`), onPress: () => { remind(locale, links[channel], account.id, d.id, name, channel); } });
  Alert.alert(t(locale, "reminder.title", { name }), links.known ? undefined : t(locale, d.contact?.phone?.trim() ? "reminder.badPhone" : "reminder.noPhone"),
    [{ text: t(locale, "debt.cancel"), style: "cancel" }, send("sms"), send("whatsapp")], { cancelable: true });
}

/** Open WhatsApp or SMS with a ready message, then ask if it was sent. Only a yes is remembered. */
export async function remind(locale: Locale, url: string, accountId: string, debtId: string, name: string, channel: "whatsapp" | "sms") {
  try { await Linking.openURL(url); } catch { Alert.alert(t(locale, "reminder.noApp")); return; }
  // Waits on the screen until the person comes back from the other app.
  Alert.alert(t(locale, "reminder.sentQ", { name }), t(locale, "reminder.sentBody"), [
    { text: t(locale, "reminder.sentNo"), style: "cancel" },
    { text: t(locale, "reminder.sentYes"), onPress: () => saveReminded(accountId, debtId, channel) },
  ]);
}

function saveReminded(accountId: string, debtId: string, channel: "whatsapp" | "sms") {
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

/** The whole history of the account that was looked at last. It can be thousands of entries, so it is kept in memory and not on the phone. */
let history: { accountId: string; data: HistoryData } | null = null;
const historyOf = (id: string | undefined) => (history && history.accountId === id ? history.data : null);

/** Every entry of every customer of the current account. It is read again whenever the debts are, which is after any change. */
export function useHistory() {
  const { account, locale } = useApp();
  const { debts, error: listError, reload } = useAccountData();
  const id = account?.id;
  const [got, setGot] = useState(() => ({ id, data: historyOf(id), error: null as string | null }));
  useEffect(() => {
    if (!id || !debts || !supabase) return;
    let latest = true;
    // What is on screen stays until the fresh copy is whole; only an empty screen fills up part by part.
    const show = (data: HistoryData) => { if (latest) setGot((g) => (g.id === id && g.data?.complete && !data.complete ? g : { id, data, error: null })); };
    listHistory(supabase, id, show).then((all) => { if (latest) history = { accountId: id, data: all }; show(all); },
      (e) => { if (latest) setGot((g) => ({ id, data: g.id === id ? g.data : null, error: errorText(locale, e) })); });
    return () => { latest = false; };
  }, [id, debts, locale]);
  const mine = got.id === id ? got : { data: historyOf(id), error: null };
  return { data: mine.data, error: listError ?? mine.error, reload };
}

/** Who recorded an entry, by user id. Empty when one person works in the account alone: then there is nothing to tell apart. */
export function usePeople(accountId: string | undefined): Record<string, string> {
  const { locale } = useApp();
  const [people, setPeople] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!supabase || !accountId) return;
    accountPeople(supabase, accountId).then((list) => {
      const members = list.filter((p) => p.user_id);
      setPeople(members.length > 1 ? Object.fromEntries(members.map((p) => [p.user_id!, p.is_me ? t(locale, "act.you") : p.email])) : {});
    }, () => null); // nice to know, never in the way
  }, [accountId, locale]);
  return people;
}
