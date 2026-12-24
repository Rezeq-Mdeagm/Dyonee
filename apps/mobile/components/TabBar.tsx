import { Pressable, View } from "react-native";
import { Text } from "./Text";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { IconChart, IconGear, IconHistory, IconHome, IconList, IconPlus } from "./Icons";

/** Bottom menu with a big add button in the middle. */
export function TabBar() {
  const { c, locale, account, canEdit } = useApp();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const start = [
    { href: "/", label: t(locale, "nav.home"), Icon: IconHome },
    { href: "/debts", label: t(locale, account?.kind === "personal" ? "nav.debts" : "nav.customers"), Icon: IconList },
  ] as const;
  const end = [
    { href: "/insights", label: t(locale, "nav.insights"), Icon: IconChart },
    { href: "/history", label: t(locale, "nav.history"), Icon: IconHistory },
    { href: "/settings", label: t(locale, "nav.settings"), Icon: IconGear },
  ] as const;
  // Two equal halves around the add button, so it is in the exact middle although one side has a tab more.
  const half = (tabs: typeof start | typeof end) => (
    <View style={{ flex: 1, flexDirection: "row" }}>
      {tabs.map(({ href, label, Icon }) => {
        const on = path === href;
        return (
          <Pressable key={href} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => router.replace(href)} style={{ flexGrow: 1, flexShrink: 1, alignItems: "center", gap: 2, minHeight: 50, justifyContent: "center" }}>
            <Icon color={on ? c.primary : c.muted} />
            <Text style={{ fontSize: 11, color: on ? c.primary : c.muted, fontWeight: on ? "600" : "400" }} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View style={{ position: "absolute", bottom: 0, start: 0, end: 0, flexDirection: "row", backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.line, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 6 }}>
      {half(start)}
      {canEdit && (
        <Pressable accessibilityRole="button" accessibilityLabel={t(locale, account?.kind === "personal" ? "action.addDebt" : "action.addCustomer")} onPress={() => router.push("/add")} style={{ width: 64, alignItems: "center" }}>
          <View style={{ width: 58, height: 58, borderRadius: 20, backgroundColor: c.action, alignItems: "center", justifyContent: "center", marginTop: -26, borderWidth: 5, borderColor: c.surface }}>
            <IconPlus color={c.actionInk} size={26} />
          </View>
          <Text style={{ fontSize: 11, color: c.primary, fontWeight: "600", marginTop: -3 }} numberOfLines={1} adjustsFontSizeToFit>{t(locale, "nav.add")}</Text>
        </Pressable>
      )}
      {half(end)}
    </View>
  );
}
