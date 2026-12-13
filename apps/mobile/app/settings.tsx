import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { t, updateAccount, type CurrencyCode } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { IconLogout } from "../components/Icons";
import { useApp } from "../lib/app";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";
import { Field } from "../components/Field";
import { LanguagePicker } from "../components/LanguagePicker";
import type { ThemeChoice } from "../lib/theme";

const CURRENCIES: CurrencyCode[] = ["ILS", "USD", "EUR", "JOD"];

export default function SettingsScreen() {
  return <Gate><Settings /></Gate>;
}

function Settings() {
  const { locale, ui, c, themeChoice, setThemeChoice, account, accounts, reloadAccounts, session, pushToken, enablePush } = useApp();
  const [name, setName] = useState(account!.name);
  const [currency, setCurrency] = useState<CurrencyCode>(account!.currency);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setName(account!.name); setCurrency(account!.currency); }, [account]);

  async function save() {
    if (!supabase || !account) return;
    await updateAccount(supabase, account.id, { name: name.trim(), currency });
    await reloadAccounts();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>{t(locale, "nav.settings")}</Text>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.theme")}</Text>
          <Chips options={(["light", "dark"] as ThemeChoice[]).map((c) => ({ value: c, label: t(locale, `theme.${c}`) }))} value={themeChoice} onChange={setThemeChoice} />
          <Text style={ui.h2}>{t(locale, "settings.language")}</Text>
          <LanguagePicker />
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{account!.name}</Text>
          <Field label={t(locale, "settings.accountName")} value={name} onChangeText={setName} />
          <Text style={ui.label}>{t(locale, "settings.currency")}</Text>
          <Chips options={CURRENCIES.map((c) => ({ value: c, label: c }))} value={currency} onChange={setCurrency} />
          <Button title={saved ? `✓ ${t(locale, "toast.saved")}` : t(locale, "settings.save")} onPress={save} disabled={!name.trim()} />
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.accounts")}</Text>
          {accounts?.map((a) => (
            <View key={a.id} style={ui.row}><Text style={ui.text}>{a.name}</Text><Text style={ui.muted}>{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}</Text></View>
          ))}
          <Button kind="soft" title={t(locale, "settings.addAccount")} onPress={() => router.push("/new-account")} />
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.notifications")}</Text>
          {pushToken ? <Text style={ui.muted}>{t(locale, "settings.pushOn")}</Text> : <Button title={t(locale, "settings.pushOff")} onPress={() => enablePush().catch(() => null)} />}
        </View>

        <Text style={ui.muted}>{t(locale, "settings.signedInAs", { email: session?.user.email ?? "" })}</Text>
        <Button kind="danger" title={t(locale, "auth.signOut")} icon={<IconLogout color={c.overdue} size={20} />} onPress={() => router.push("/sign-out")} />
      </ScrollView>
      <TabBar />
    </SafeAreaView>
  );
}
