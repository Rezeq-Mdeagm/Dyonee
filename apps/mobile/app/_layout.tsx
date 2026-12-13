import { useEffect, useMemo, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { Locale } from "@dyonee/core";
import { applyDirection, deviceLocale } from "../lib/locale";
import { registerForPush } from "../lib/notifications";
import { LocaleContext } from "../lib/localeContext";


export default function RootLayout() {
  const [locale, setLocale] = useState<Locale>(deviceLocale);

  useEffect(() => {
    applyDirection(locale);
  }, [locale]);

  useEffect(() => {
    // TODO: save the token to the devices table once login is in place.
    registerForPush().catch(() => null);
  }, []);

  const value = useMemo(() => ({ locale, setLocale }), [locale]);
  return (
    <LocaleContext.Provider value={value}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#F4F5FA" } }} />
    </LocaleContext.Provider>
  );
}
