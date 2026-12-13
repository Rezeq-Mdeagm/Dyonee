import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { AppProvider } from "../lib/app";

export default function RootLayout() {
  // Tapping a notification opens that debt.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      const debtId = res.notification.request.content.data?.debtId;
      if (typeof debtId === "string" && debtId) router.push(`/debt/${debtId}`);
    });
    return () => sub.remove();
  }, []);

  return (
    <AppProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#F4F5FA" } }} />
    </AppProvider>
  );
}
