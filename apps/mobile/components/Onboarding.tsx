import { useState } from "react";
import { Pressable, ScrollView } from "react-native";
import { Text } from "./Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { createAccount, t, type AccountKind } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Field } from "./Field";
import { Button } from "./Button";
import { InvitesCard } from "./InvitesCard";

export function Onboarding({ canCancel }: { canCancel?: boolean }) {
  const { locale, reloadAccounts, setAccountId, ui, c } = useApp();
  const [kind, setKind] = useState<AccountKind>("shop");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!supabase) return;
    setBusy(true); setError(null);
    try {
      const id = await createAccount(supabase, kind, name, locale);
      setAccountId(id);
      await reloadAccounts();
      if (canCancel) router.replace("/");
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        {!canCancel && <InvitesCard />}
        <Text style={ui.h1}>{t(locale, "onb.title")}</Text>
        <Text style={ui.muted}>{t(locale, "onb.question")}</Text>
        {(["shop", "personal"] as const).map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: kind === k }}
            style={[ui.card, { borderWidth: 2, borderColor: kind === k ? c.primary : "transparent" }]}>
            <Text style={ui.h2}>{t(locale, k === "shop" ? "mode.shop" : "mode.personal")}</Text>
            <Text style={ui.muted}>{t(locale, k === "shop" ? "onb.shopDesc" : "onb.personalDesc")}</Text>
          </Pressable>
        ))}
        <Field label={t(locale, "onb.name")} value={name} onChangeText={setName} />
        {error && <Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>}
        <Button title={t(locale, "onb.create")} onPress={submit} busy={busy} disabled={!name.trim()} />
        {canCancel && <Button ghost title={t(locale, "debt.cancel")} onPress={() => router.back()} />}
      </ScrollView>
    </SafeAreaView>
  );
}
