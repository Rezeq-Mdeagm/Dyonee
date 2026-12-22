import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { formatMoney, t, type DebtRow, type Locale } from "@dyonee/core";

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

/** iPhones keep at most 64 waiting notifications and drop the rest without a word. The nearest ones matter; later ones follow as the app is used. */
const MAX_WAITING = 60;

/**
 * Local reminders on this phone: for each open debt with a reminder, one notification at 09:00
 * the set number of days before its due date. Re-run after every change; it replaces this account's old ones.
 */
export async function syncReminders(accountId: string, debts: DebtRow[], locale: Locale) {
  if (pushOn) return;
  const coming = debts.flatMap((d) => {
    if (d.remind_days == null || !d.due_date || d.status !== "open" || d.balance <= 0) return [];
    const when = new Date(d.due_date + "T09:00:00");
    when.setDate(when.getDate() - d.remind_days);
    return when.getTime() > Date.now() ? [{ d, when }] : [];
  }).sort((a, b) => a.when.getTime() - b.when.getTime()).slice(0, MAX_WAITING);
  if (coming.length) await remindersAllowed(true);
  await cancelReminders((id) => id === accountId);
  for (const { d, when } of coming) {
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
}
