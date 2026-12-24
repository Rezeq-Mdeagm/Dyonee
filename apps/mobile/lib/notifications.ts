import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import { formatMoney, localIsoDate, t, type DebtRow, type Locale } from "@dyonee/core";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const channel = async () => {
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("debts", { name: "Debts", importance: Notifications.AndroidImportance.HIGH });
};

/** Whether the phone lets Dyonee show reminders: "ask" when it can still ask, "off" when only the phone's settings can change it. */
export type Allowed = "on" | "ask" | "off";
export async function remindersAllowed(ask = false): Promise<Allowed> {
  await channel();
  let p = await Notifications.getPermissionsAsync();
  if (ask && !p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  return p.granted ? "on" : p.canAskAgain ? "ask" : "off";
}

/**
 * This phone's push address, to save in the devices table, or null. It needs an Expo project number in app.json
 * (extra.eas.projectId, see the README). Without one the reminders below still work; they are kept on the phone itself.
 */
export async function registerForPush(): Promise<string | null> {
  const projectId = (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? Constants.easConfig?.projectId;
  if (!Device.isDevice || !projectId || (await remindersAllowed(true)) !== "on") return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** The server sends the same reminders by push. Once that works on this phone, its own ones would only repeat them. */
let pushOn = false;
export async function setPushOn(on: boolean) {
  pushOn = on;
  if (on) await cancelReminders(() => true);
}

async function cancelReminders(which: (accountId: unknown) => boolean) {
  const waiting = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(waiting
    .filter((n) => n.content.data?.kind === "remind" && which(n.content.data.accountId))
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Drop the waiting reminders of every account but these: they hold names and amounts, so they go when the access goes. */
export const keepRemindersOf = (accountIds: string[]) => cancelReminders((id) => !accountIds.includes(String(id)));

/** Shows one right now, so the person can see that this phone lets Dyonee through. False when it doesn't. */
export async function showTest(locale: Locale): Promise<boolean> {
  if ((await remindersAllowed(true)) !== "on") return false;
  await Notifications.scheduleNotificationAsync({ content: { title: t(locale, "settings.testTitle"), body: t(locale, "settings.testBody") }, trigger: { channelId: "debts" } });
  return true;
}

/** How many reminders this phone will still show. */
export async function waitingReminders(): Promise<number> {
  return (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.content.data?.kind === "remind").length;
}

/**
 * Which reminders this phone already planned, and for when. A reminder set after 09:00 for today still has to show today,
 * but one that already showed must not come again each time the app opens.
 */
const plannedFile = () => new File(Paths.document, "planned-reminders.json");
function readPlanned(): Record<string, number> {
  try { const f = plannedFile(); return f.exists ? (JSON.parse(f.textSync()) as Record<string, number>) : {}; } catch { return {}; }
}
function writePlanned(p: Record<string, number>) {
  // Two days later nothing asks for it anymore.
  const kept = Object.fromEntries(Object.entries(p).filter(([, at]) => at > Date.now() - 2 * 86_400_000));
  try { plannedFile().write(JSON.stringify(kept)); } catch { /* no space: at worst one reminder shows twice */ }
}

/** iPhones keep at most 64 waiting notifications and drop the rest without a word. The nearest ones matter; later ones follow as the app is used. */
const MAX_WAITING = 60;

/**
 * Local reminders on this phone: for each open debt with a reminder, one notification at 09:00
 * the set number of days before its due date. One that is set later on that day itself shows a minute later.
 * Re-run after every change; it replaces this account's old ones.
 */
export async function syncReminders(accountId: string, debts: DebtRow[], locale: Locale) {
  if (pushOn) return;
  const planned = readPlanned(), now = Date.now();
  const coming = debts.flatMap((d) => {
    if (d.remind_days == null || !d.due_date || d.status !== "open" || d.balance <= 0) return [];
    const when = new Date(d.due_date + "T09:00:00");
    when.setDate(when.getDate() - d.remind_days);
    const key = `${d.id}:${d.due_date}:${d.remind_days}`, before = planned[key];
    if (when.getTime() > now) return [{ d, when, key }];
    if (localIsoDate(when) !== localIsoDate()) return [];
    // Its time today has passed: soon if it wasn't planned yet, as planned if that is still ahead, never twice.
    return before === undefined ? [{ d, when: new Date(now + 60_000), key }] : before > now ? [{ d, when: new Date(before), key }] : [];
  }).sort((a, b) => a.when.getTime() - b.when.getTime()).slice(0, MAX_WAITING);
  if (coming.length && (await remindersAllowed(true)) !== "on") return;
  await cancelReminders((id) => id === accountId);
  for (const { d, when, key } of coming) {
    planned[key] = when.getTime();
    const name = d.contact?.name ?? "";
    await Notifications.scheduleNotificationAsync({
      identifier: `remind-${d.id}`,
      content: {
        title: d.remind_days === 0 ? t(locale, "debt.remindToday") : t(locale, "notify.dueSoonTitle", { name }),
        body: `${name} · ${formatMoney(d.balance, d.currency, locale)}`,
        data: { debtId: d.id, kind: "remind", accountId },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: "debts" },
    });
  }
  writePlanned(planned);
}
