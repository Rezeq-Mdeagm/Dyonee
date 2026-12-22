import { View } from "react-native";
import { Text } from "./Text";
import { LOCALES, LOCALE_LABELS, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Chips } from "./Chips";

export function LanguagePicker() {
  const { locale, setLocale, needsRestart, ui } = useApp();
  return (
    <View style={{ gap: 8 }}>
      <Chips scroll options={LOCALES.map((l) => ({ value: l, label: LOCALE_LABELS[l] }))} value={locale} onChange={setLocale} />
      {needsRestart && <Text style={ui.muted}>{t(locale, "settings.restart")}</Text>}
    </View>
  );
}
