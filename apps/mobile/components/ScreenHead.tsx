import { I18nManager, Pressable, View } from "react-native";
import { router } from "expo-router";
import { t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { IconBack } from "./Icons";
import { Text } from "./Text";

/** Back button, title and one line of explanation, for a screen that is opened from another one. */
export function ScreenHead({ title, help }: { title: string; help?: string }) {
  const { ui, c, locale } = useApp();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable style={ui.iconBtn} accessibilityRole="button" accessibilityLabel={t(locale, "common.back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
          <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}><IconBack color={c.ink} /></View>
        </Pressable>
        <Text style={[ui.h1, { flex: 1 }]} accessibilityRole="header">{title}</Text>
      </View>
      {help ? <Text style={ui.muted}>{help}</Text> : null}
    </View>
  );
}
