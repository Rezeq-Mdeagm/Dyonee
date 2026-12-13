import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { formatMoney, t, type Debt, type Locale } from "@dyonee/core";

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
 * Local reminder on this phone, N days before a debt is due.
 * Server-side pushes (overdue, payment received, daily summary) come from a scheduled function.
 */
export async function scheduleDueReminder(
  debt: Pick<Debt, "id" | "dueDate" | "currency">,
  contactName: string,
  amount: number,
  locale: Locale,
  daysBefore = 2,
) {
  if (!debt.dueDate) return null;
  const when = new Date(debt.dueDate + "T09:00:00");
  when.setDate(when.getDate() - daysBefore);
  if (when.getTime() <= Date.now()) return null;
  return Notifications.scheduleNotificationAsync({
    content: {
      title: t(locale, "notify.dueSoonTitle", { name: contactName }),
      body: formatMoney(amount, debt.currency, locale),
      data: { debtId: debt.id },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
  });
}
