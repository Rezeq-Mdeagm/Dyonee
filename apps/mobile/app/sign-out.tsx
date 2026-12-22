import { useState } from "react";
import { View } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { forgetDevice, signOut, t } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "../components/Button";
import { IconLogout } from "../components/Icons";

/** Asks before signing out, and shows which email is signed in. */
export default function SignOutScreen() {
  const { locale, ui, c, session, pushToken } = useApp();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    // Stop this phone's notifications first, so the next person who signs in here doesn't get mine.
    if (supabase && pushToken) await forgetDevice(supabase, pushToken).catch(() => null);
    if (supabase) await signOut(supabase).catch(() => null);
    router.replace("/");
  }

  return (
    <SafeAreaView style={[ui.screen, { justifyContent: "center" }]}>
      <View style={[ui.content, { paddingBottom: 20, alignItems: "stretch" }]}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.overdueBg, alignItems: "center", justifyContent: "center", alignSelf: "center" }}>
          <IconLogout color={c.overdue} size={30} />
        </View>
        <Text style={[ui.h1, { textAlign: "center" }]}>{t(locale, "auth.signOut")}</Text>
        <Text style={[ui.text, { textAlign: "center" }]}>{t(locale, "auth.signOutConfirm")}</Text>
        {session?.user.email ? <Text style={[ui.muted, { textAlign: "center" }]}>{t(locale, "settings.signedInAs", { email: session.user.email })}</Text> : null}
        <View style={{ height: 12 }} />
        <Button kind="danger" title={t(locale, "auth.signOut")} icon={<IconLogout color={c.overdue} size={20} />} onPress={confirm} busy={busy} />
        <Button ghost title={t(locale, "debt.cancel")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/settings"))} />
      </View>
    </SafeAreaView>
  );
}
