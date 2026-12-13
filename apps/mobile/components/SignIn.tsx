import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { appName, sendLoginCode, t, verifyLoginCode } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { ui } from "../lib/theme";
import { Field } from "./Field";
import { Button } from "./Button";
import { LanguagePicker } from "./LanguagePicker";

export function SignIn() {
  const { locale } = useApp();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      if (!sent) { await sendLoginCode(supabase, email); setSent(true); }
      else await verifyLoginCode(supabase, email, code);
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
          <Text style={ui.muted}>{sent ? t(locale, "auth.codeSent", { email }) : t(locale, "auth.subtitle")}</Text>
          {!sent ? (
            <Field label={t(locale, "auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          ) : (
            <Field label={t(locale, "auth.code")} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} />
          )}
          {error && <Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>}
          <Button title={sent ? t(locale, "auth.verify") : t(locale, "auth.sendCode")} onPress={submit} busy={busy} disabled={sent ? code.length < 6 : !email.includes("@")} />
          {sent && <Button ghost title={t(locale, "auth.changeEmail")} onPress={() => { setSent(false); setCode(""); }} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
