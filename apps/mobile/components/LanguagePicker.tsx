import { Pressable, Text, View } from "react-native";
import { LOCALES, LOCALE_LABELS, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { C, ui } from "../lib/theme";

export function LanguagePicker() {
  const { locale, setLocale, needsRestart } = useApp();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {LOCALES.map((l) => (
          <Pressable key={l} onPress={() => setLocale(l)} accessibilityRole="button" accessibilityState={{ selected: l === locale }}
            style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: l === locale ? C.ink : C.surface }}>
            <Text style={{ color: l === locale ? "#FFFFFF" : C.ink, fontSize: 13 }}>{LOCALE_LABELS[l]}</Text>
          </Pressable>
        ))}
      </View>
      {needsRestart && <Text style={ui.muted}>{t(locale, "settings.restart")}</Text>}
    </View>
  );
}
