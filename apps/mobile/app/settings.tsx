import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Switch, View } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { deleteAccount, inviteFriendText, t, updateAccount, whatsappShareUrl, type AccountRow } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { IconLogout, IconSend } from "../components/Icons";
import { useApp } from "../lib/app";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";
import { Field } from "../components/Field";
import { LanguagePicker } from "../components/LanguagePicker";
import type { ThemeChoice } from "../lib/theme";
import { useLock } from "../lib/lock";
import { PeopleCard } from "../components/PeopleCard";

export default function SettingsScreen() {
  return <Gate><Settings /></Gate>;
}

function Settings() {
  const { locale, ui, c, themeChoice, setThemeChoice, account, accounts, reloadAccounts, session, pushToken, enablePush } = useApp();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  const lock = useLock();

  function askRemove(a: AccountRow) {
    Alert.alert(t(locale, "acct.removeQ", { name: a.name }), t(locale, "acct.removeBody"), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "acct.removeYes"), style: "destructive", onPress: async () => {
        if (!supabase) return;
        try { await deleteAccount(supabase, a.id); await reloadAccounts(); }
        catch (e) { Alert.alert(t(locale, "common.error", { message: (e as Error).message })); }
      } },
    ]);
  }

  async function save() {
    if (!supabase || !renaming || !name.trim()) return;
    await updateAccount(supabase, renaming, { name: name.trim() });
    await reloadAccounts();
    setRenaming(null);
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
          <Text style={ui.h2}>{t(locale, "settings.accounts")}</Text>
          {saved && <Text style={{ color: c.paid, fontWeight: "600", textAlign: "left" }}>✓ {t(locale, "acct.renamed")}</Text>}
          {accounts?.map((a) => renaming === a.id ? (
            <View key={a.id} style={{ gap: 8 }}>
              <Field label={t(locale, "settings.accountName")} value={name} onChangeText={setName} autoFocus />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button flex title={t(locale, "settings.save")} onPress={save} disabled={!name.trim()} />
                <Button flex kind="soft" title={t(locale, "acct.cancel")} onPress={() => setRenaming(null)} />
              </View>
            </View>
          ) : (
            <View key={a.id} style={ui.row}>
              <View style={{ flex: 1 }}>
                <Text style={ui.label}>{a.name}{a.id === account!.id ? ` · ${t(locale, "acct.current")}` : ""}</Text>
                <Text style={ui.muted}>{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}{a.role !== "owner" ? ` · ${t(locale, a.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}` : ""}</Text>
              </View>
              {a.role === "owner" && <>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setRenaming(a.id); setName(a.name); }}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: c.primarySoft }}>
                <Text style={{ color: c.primary, fontWeight: "600" }}>{t(locale, "acct.rename")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => askRemove(a)}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: c.overdueBg }}>
                <Text style={{ color: c.overdue, fontWeight: "600" }}>{t(locale, "acct.remove")}</Text>
              </Pressable>
              </>}
            </View>
          ))}
          <Button kind="soft" title={t(locale, "settings.addAccount")} onPress={() => router.push("/new-account")} />
        </View>

        <PeopleCard />

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "lock.title")}</Text>
          <View style={ui.row}>
            <Text style={[ui.label, { flex: 1 }]}>{t(locale, "lock.toggle")}</Text>
            <Switch value={lock.enabled} accessibilityLabel={t(locale, "lock.toggle")} trackColor={{ true: c.primary }}
              onValueChange={async (on) => { const res = await lock.setEnabled(on); if (res === "none") Alert.alert(t(locale, "lock.title"), t(locale, "lock.unavailable")); }} />
          </View>
          <Text style={ui.muted}>{t(locale, "lock.help")}</Text>
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.notifications")}</Text>
          {pushToken ? <Text style={ui.muted}>{t(locale, "settings.pushOn")}</Text> : <Button title={t(locale, "settings.pushOff")} onPress={() => enablePush().catch(() => null)} />}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "friend.title")}</Text>
          <Text style={ui.muted}>{t(locale, "friend.help")}</Text>
          <Button kind="soft" title={t(locale, "friend.send")} icon={<IconSend color={c.primary} size={18} />} onPress={() => Linking.openURL(whatsappShareUrl(inviteFriendText(locale)))} />
        </View>

        <Text style={ui.muted}>{t(locale, "settings.signedInAs", { email: session?.user.email ?? "" })}</Text>
        <Button kind="danger" title={t(locale, "auth.signOut")} icon={<IconLogout color={c.overdue} size={20} />} onPress={() => router.push("/sign-out")} />
      </ScrollView>
      <TabBar />
    </SafeAreaView>
  );
}
