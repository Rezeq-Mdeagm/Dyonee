import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { signOut, t } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { ui } from "../lib/theme";
import { Button } from "../components/Button";
import { LanguagePicker } from "../components/LanguagePicker";

export default function Settings() {
  const { locale, pushToken, enablePush } = useApp();
  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content}>
        <Button ghost title={t(locale, "common.back")} onPress={() => router.back()} />
        <Text style={ui.h1}>{t(locale, "nav.settings")}</Text>
        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.language")}</Text>
          <LanguagePicker />
        </View>
        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.notifications")}</Text>
          {pushToken ? <Text style={ui.muted}>{t(locale, "settings.pushOn")}</Text> : <Button title={t(locale, "settings.pushOff")} onPress={() => enablePush().catch(() => null)} />}
        </View>
        <Button ghost title={t(locale, "auth.signOut")} onPress={async () => { if (supabase) await signOut(supabase); router.replace("/"); }} />
      </ScrollView>
    </SafeAreaView>
  );
}
