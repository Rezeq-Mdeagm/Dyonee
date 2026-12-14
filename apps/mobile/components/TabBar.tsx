import { Pressable, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { IconChart, IconGear, IconHome, IconList, IconPlus } from "./Icons";

/** Bottom menu with a big add button in the middle. */
export function TabBar() {
  const { c, locale, account, canEdit } = useApp();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const tabs = [
    { href: "/", label: t(locale, "nav.home"), Icon: IconHome },
    { href: "/debts", label: t(locale, account?.kind === "personal" ? "nav.debts" : "nav.customers"), Icon: IconList },
    ...(canEdit ? [{ href: "add", label: t(locale, account?.kind === "personal" ? "action.addDebt" : "action.addCustomer"), Icon: IconPlus }] : []),
    { href: "/insights", label: t(locale, "nav.insights"), Icon: IconChart },
    { href: "/settings", label: t(locale, "nav.settings"), Icon: IconGear },
  ];
  return (
    <View style={{ position: "absolute", bottom: 0, start: 0, end: 0, flexDirection: "row", backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.line, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 6 }}>
      {tabs.map(({ href, label, Icon }) => {
        if (href === "add") {
          return (
            <Pressable key={href} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push("/add")} style={{ flex: 1, alignItems: "center" }}>
              <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", marginTop: -22, shadowColor: c.primary, shadowOpacity: 0.35, shadowRadius: 10, elevation: 6 }}>
                <IconPlus color={c.primaryInk} size={28} />
              </View>
            </Pressable>
          );
        }
        const on = path === href;
        return (
          <Pressable key={href} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => router.replace(href)} style={{ flex: 1, alignItems: "center", gap: 2, minHeight: 50, justifyContent: "center" }}>
            <Icon color={on ? c.primary : c.muted} />
            <Text style={{ fontSize: 11, color: on ? c.primary : c.muted, fontWeight: on ? "600" : "400" }} numberOfLines={1}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
