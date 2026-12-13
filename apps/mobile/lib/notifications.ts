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

/** Ask permission and return this phone's Expo push token, to save in the devices table. */
export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("debts", {
      name: "Debts",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  return token.data;
}

/**
 * Local reminders on this phone: for each open debt with a reminder, one notification at 09:00
 * the set number of days before its due date. Re-run after every change; it replaces this account's old ones.
 */
export async function syncReminders(accountId: string, debts: DebtRow[], locale: Locale) {
  if (debts.some((d) => d.remind_days != null)) {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("debts", { name: "Debts", importance: Notifications.AndroidImportance.HIGH });
    }
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) await Notifications.requestPermissionsAsync();
  }
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((n) => n.content.data?.kind === "remind" && n.content.data?.accountId === accountId)
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  for (const d of debts) {
    if (d.remind_days == null || !d.due_date || d.status !== "open" || d.balance <= 0) continue;
    const when = new Date(d.due_date + "T09:00:00");
    when.setDate(when.getDate() - d.remind_days);
    if (when.getTime() <= Date.now()) continue;
    const name = d.contact?.name ?? "";
    await Notifications.scheduleNotificationAsync({
      identifier: `remind-${d.id}`,
      content: {
        title: t(locale, d.remind_days === 0 ? "debt.remindToday" : "notify.dueSoonTitle", { name }),
        body: `${name} · ${formatMoney(d.balance, d.currency, locale)}`,
        data: { debtId: d.id, kind: "remind", accountId },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: "debts" },
    });
  }
}
