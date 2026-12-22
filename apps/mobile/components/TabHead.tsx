import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { IconGear } from "./Icons";
import { Text } from "./Text";

/** The name of a main screen, its own buttons, and the way to Settings, which every main screen has in the same corner. */
export function TabHead({ title, children }: { title: string; children?: ReactNode }) {
  const { ui } = useApp();
  return (
    <View style={ui.row}>
      <Text style={[ui.h1, { flex: 1 }]} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      {children}
      <SettingsButton />
    </View>
  );
}

export function SettingsButton() {
  const { ui, c, locale } = useApp();
  return <Pressable style={ui.iconBtn} accessibilityRole="button" accessibilityLabel={t(locale, "nav.settings")} onPress={() => router.push("/settings")}><IconGear color={c.ink} /></Pressable>;
}
