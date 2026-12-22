import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { completeLoginFromUrl, t } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "../components/Button";

/** The email sign-in link opens this screen; it reads the tokens from the link and signs in. */
export default function AuthCallback() {
  const { locale, ui, c } = useApp();
  const url = Linking.useLinkingURL();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url || !supabase) return;
    completeLoginFromUrl(supabase, url)
      .then(() => router.replace("/"))
      .catch((e: Error) => setError(e.message));
  }, [url]);

  return (
    <SafeAreaView style={[ui.screen, { alignItems: "center", justifyContent: "center", padding: 24, gap: 16 }]}>
      {error ? (
        <>
          <Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>
          <Button title={t(locale, "common.back")} onPress={() => router.replace("/")} />
        </>
      ) : (
        <>
          <ActivityIndicator color={c.primary} />
          <Text style={ui.muted}>{t(locale, "auth.signingIn")}</Text>
        </>
      )}
    </SafeAreaView>
  );
}
