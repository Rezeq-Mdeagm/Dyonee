import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { appName, sendLoginLink, t } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { authRedirectUrl } from "../lib/authLink";
import { ui } from "../lib/theme";
import { Field } from "./Field";
import { Button } from "./Button";
import { LanguagePicker } from "./LanguagePicker";

export function SignIn() {
  const { locale } = useApp();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      await sendLoginLink(supabase, email, authRedirectUrl());
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={ui.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[ui.content, { paddingTop: 48 }]} keyboardShouldPersistTaps="handled">
          <LanguagePicker />
          <Text style={[ui.h1, { fontSize: 32 }]}>{appName(locale)}</Text>
          <Text style={ui.h2}>{t(locale, "auth.title")}</Text>
          {sent ? (
            <>
              <Text style={[ui.label, { fontWeight: "400", lineHeight: 22 }]} accessibilityLiveRegion="polite">{t(locale, "auth.linkSentPhone", { email })}</Text>
              <Button ghost title={t(locale, "auth.changeEmail")} onPress={() => setSent(false)} />
            </>
          ) : (
            <>
              <Text style={ui.muted}>{t(locale, "auth.subtitleLink")}</Text>
              <Field label={t(locale, "auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
              {error && <Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>}
              <Button title={t(locale, "auth.sendLink")} onPress={submit} busy={busy} disabled={!email.includes("@")} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
