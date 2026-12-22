import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { AppProvider, useApp } from "../lib/app";
import { LockGate } from "../lib/lock";
import { Toast } from "../components/Toast";

function Shell() {
  const { dark, c } = useApp();
  return (
    <LockGate>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "fade" }}>
        <Stack.Screen name="add" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="quick" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="sign-out" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
      </Stack>
      <Toast />
    </LockGate>
  );
}

export default function RootLayout() {
  // Tapping a notification opens that debt, also when the app was closed.
  useEffect(() => {
    const open = (res: Notifications.NotificationResponse) => {
      const debtId = res.notification.request.content.data?.debtId;
      Notifications.clearLastNotificationResponse();
      if (typeof debtId === "string" && debtId) router.push(`/debt/${debtId}`);
    };
    const first = Notifications.getLastNotificationResponse();
    if (first) open(first);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
