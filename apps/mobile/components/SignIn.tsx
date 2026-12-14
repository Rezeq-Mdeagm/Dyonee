import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import Svg, { Path } from "react-native-svg";
import {
  PASSWORD_RULES, appName, authErrorKey, completeLoginFromUrl, isPasswordOk, passwordChecks, sendPasswordReset, signInWithGoogle, signInWithPassword, signUpWithPassword, t,
} from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { authRedirectUrl } from "../lib/authLink";
import { Field } from "./Field";
import { Button } from "./Button";
import { LanguagePicker } from "./LanguagePicker";

type Mode = "signin" | "signup" | "forgot";

WebBrowser.maybeCompleteAuthSession();

export function SignIn() {
  const { locale, ui, c, suspendedNotice } = useApp();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(suspendedNotice ? t(locale, "auth.suspended") : null);
  const [info, setInfo] = useState<string | null>(null);
  if (!supabase) return null;
  const db = supabase;

  async function submit() {
    setError(null); setInfo(null);
    if (mode === "signup" && !isPasswordOk(password)) { setError(t(locale, "auth.passwordWeak")); return; }
    if (mode === "signup" && password !== confirm) { setError(t(locale, "auth.passwordMismatch")); return; }
    setBusy(true);
    try {
      if (mode === "signin") await signInWithPassword(db, email, password);
      else if (mode === "signup") {
        const { signedIn } = await signUpWithPassword(db, email, password, authRedirectUrl());
        if (!signedIn) setInfo(t(locale, "auth.confirmEmail", { email }));
      } else {
        await sendPasswordReset(db, email, "https://dyonee.vercel.app/" + locale + "/reset");
        setInfo(t(locale, "auth.resetSent", { email }));
      }
    } catch (e) { const m = (e as Error).message; const k = authErrorKey(m); setError(k ? t(locale, k) : t(locale, "common.error", { message: m })); }
    finally { setBusy(false); }
  }

  async function google() {
    setError(null);
    try {
      const redirect = authRedirectUrl();
      const url = await signInWithGoogle(db, redirect, true);
      if (!url) return;
      const res = await WebBrowser.openAuthSessionAsync(url, redirect);
      if (res.type === "success") await completeLoginFromUrl(db, res.url);
    } catch (e) { setError(t(locale, "common.error", { message: (e as Error).message })); }
  }

  // Sign in and Create account are separate forms: switching tabs starts with empty boxes.
  function switchTab(m: Mode) {
    if (m === mode) return;
    setMode(m); setEmail(""); setPassword(""); setConfirm(""); setError(null); setInfo(null);
  }
  const checks = passwordChecks(password);

  const tab = (m: Mode, label: string) => (
    <Pressable onPress={() => switchTab(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
      style={{ flex: 1, minHeight: 42, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: mode === m ? c.surface : "transparent" }}>
      <Text style={{ fontWeight: "600", color: mode === m ? c.ink : c.muted }}>{label}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={ui.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[ui.content, { paddingTop: 24 }]} keyboardShouldPersistTaps="handled">
          <LanguagePicker />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 }}>
            <Image source={require("../assets/icon.png")} style={{ width: 52, height: 52, borderRadius: 14 }} accessibilityIgnoresInvertColors />
            <Text style={[ui.h1, { fontSize: 30 }]}>{appName(locale)}</Text>
          </View>
          <Text style={ui.h2}>{mode === "signup" ? t(locale, "auth.welcomeNew") : mode === "forgot" ? t(locale, "auth.forgot") : t(locale, "auth.welcome")}</Text>

          {mode !== "forgot" && (
            <>
              <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 14, padding: 4, gap: 4, borderWidth: 1, borderColor: c.line }} accessibilityRole="tablist">
                {tab("signin", t(locale, "auth.signIn"))}
                {tab("signup", t(locale, "auth.signUp"))}
              </View>
              <Button ghost title={t(locale, "auth.google")} onPress={google} icon={
                <Svg width={20} height={20} viewBox="0 0 48 48">
                  <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z" />
                  <Path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z" />
                </Svg>
              } />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: c.line }} /><Text style={ui.muted}>{t(locale, "auth.or")}</Text><View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
              </View>
            </>
          )}

          <Field label={t(locale, "auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
          {mode !== "forgot" && (
            <Field label={t(locale, "auth.password")} value={password} onChangeText={setPassword} password autoCapitalize="none"
              autoComplete={mode === "signup" ? "new-password" : "current-password"} key={`pw-${mode}`} />
          )}
          {mode === "signup" && (
            <View style={{ gap: 4 }} accessibilityLiveRegion="polite">
              {PASSWORD_RULES.map((r) => (
                <Text key={r} style={[ui.muted, checks[r] && { color: c.paid }]}>{checks[r] ? "✓" : "○"}  {t(locale, `auth.rule.${r}`)}</Text>
              ))}
            </View>
          )}
          {mode === "signup" && (
            <Field label={t(locale, "auth.confirmPassword")} value={confirm} onChangeText={setConfirm} password autoCapitalize="none" autoComplete="new-password" />
          )}
          {error && <Text style={ui.error}>{error}</Text>}
          {info && <Text style={[ui.error, { color: c.paid, backgroundColor: c.paidBg }]}>{info}</Text>}
          <Button title={mode === "signin" ? t(locale, "auth.signIn") : mode === "signup" ? t(locale, "auth.signUp") : t(locale, "auth.sendLink")}
            onPress={submit} busy={busy} disabled={!email.includes("@") || (mode !== "forgot" && password.length < 6) || (mode === "signup" && confirm.length < 8)} />
          <Pressable onPress={() => setMode(mode === "forgot" ? "signin" : "forgot")} style={{ alignSelf: "center", padding: 10 }}>
            <Text style={{ color: c.primary, fontWeight: "600" }}>{mode === "forgot" ? t(locale, "common.back") : t(locale, "auth.forgot")}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
