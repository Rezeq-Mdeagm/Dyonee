import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { AppProvider, useApp } from "../lib/app";
import { LockGate } from "../lib/lock";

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
    </LockGate>
  );
}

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
      <Shell />
    </AppProvider>
  );
}
