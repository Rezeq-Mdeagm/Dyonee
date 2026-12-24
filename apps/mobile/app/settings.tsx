import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, Linking, Pressable, ScrollView, Switch, View } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { deleteAccount, errorText, t, updateAccount, type AccountRow } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { IconHistory, IconLogout, IconTrash } from "../components/Icons";
import { remindersAllowed, showTest, waitingReminders, type Allowed } from "../lib/notifications";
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
  const { locale, ui, c, themeChoice, setThemeChoice, account, accounts, reloadAccounts, session, toast } = useApp();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState("");
  const lock = useLock();

  // An account is gone for good, with everything in it, so its name has to be typed first.
  const [removing, setRemoving] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  async function remove(a: AccountRow) {
    if (!supabase) return;
    setBusy(true);
    try { await deleteAccount(supabase, a.id); setRemoving(null); await reloadAccounts(); }
    catch (e) { toast(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!supabase || !renaming || !name.trim()) return;
    try {
      await updateAccount(supabase, renaming, { name: name.trim() });
      await reloadAccounts();
      setRenaming(null);
      toast(t(locale, "acct.renamed"));
    } catch (e) { toast(errorText(locale, e)); }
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
          <Text style={ui.h2}>{t(locale, "act.title")}</Text>
          <Text style={ui.muted}>{t(locale, "act.help")}</Text>
          <Button kind="soft" title={t(locale, "act.open")} icon={<IconHistory color={c.primary} size={18} />} onPress={() => router.push("/activity")} />
          <Text style={[ui.h2, { marginTop: 10 }]}>{t(locale, "trash.title")}</Text>
          <Text style={ui.muted}>{t(locale, "trash.help")}</Text>
          <Button ghost title={t(locale, "trash.open")} icon={<IconTrash color={c.ink} size={18} />} onPress={() => router.push("/trash")} />
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "settings.accounts")}</Text>
          {accounts?.map((a) => renaming === a.id ? (
            <View key={a.id} style={{ gap: 8 }}>
              <Field label={t(locale, "settings.accountName")} value={name} onChangeText={setName} autoFocus maxLength={200} />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button flex title={t(locale, "settings.save")} onPress={save} disabled={!name.trim()} />
                <Button flex kind="soft" title={t(locale, "acct.cancel")} onPress={() => setRenaming(null)} />
              </View>
            </View>
          ) : removing === a.id ? (
            <View key={a.id} style={{ gap: 8 }}>
              <Text style={ui.label}>{t(locale, "acct.removeQ", { name: a.name })}</Text>
              <Text style={ui.muted}>{t(locale, "acct.removeBody")}</Text>
              <Field label={t(locale, "acct.typeName", { name: a.name })} value={typed} onChangeText={setTyped} autoFocus autoCorrect={false} />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button flex kind="danger" title={t(locale, "acct.removeYes")} onPress={() => remove(a)} busy={busy} disabled={typed.trim() !== a.name.trim()} />
                <Button flex kind="soft" title={t(locale, "acct.cancel")} onPress={() => setRemoving(null)} disabled={busy} />
              </View>
            </View>
          ) : (
            <View key={a.id} style={ui.row}>
              <View style={{ flex: 1 }}>
                <Text style={ui.label}>{a.name}{a.id === account!.id ? ` · ${t(locale, "acct.current")}` : ""}</Text>
                <Text style={ui.muted}>{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}{a.role !== "owner" ? ` · ${t(locale, a.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}` : ""}</Text>
              </View>
              {a.role === "owner" && <>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setRemoving(null); setRenaming(a.id); setName(a.name); }}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: c.primarySoft }}>
                <Text style={{ color: c.primary, fontWeight: "600" }}>{t(locale, "acct.rename")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setRenaming(null); setRemoving(a.id); setTyped(""); }}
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

        <Reminders />

        <Text style={ui.muted}>{t(locale, "settings.signedInAs", { email: session?.user.email ?? "" })}</Text>
        <Button kind="danger" title={t(locale, "auth.signOut")} icon={<IconLogout color={c.overdue} size={20} />} onPress={() => router.push("/sign-out")} />
      </ScrollView>
      <TabBar />
    </SafeAreaView>
  );
}

/** Says whether this phone will really show the reminders, and leads to the place where that can be changed. */
function Reminders() {
  const { locale, ui, pushToken } = useApp();
  const [allowed, setAllowed] = useState<Allowed | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const check = useCallback((ask = false) => { remindersAllowed(ask).then(setAllowed, () => null); waitingReminders().then(setWaiting, () => null); }, []);
  // Coming back from the phone's settings can have changed it.
  useEffect(() => { check(); const sub = AppState.addEventListener("change", (s) => { if (s === "active") check(); }); return () => sub.remove(); }, [check]);
  if (!allowed) return null;
  return (
    <View style={ui.card}>
      <Text style={ui.h2}>{t(locale, "settings.notifications")}</Text>
      {allowed === "ask" ? <Button kind="soft" title={t(locale, "settings.pushOff")} onPress={() => check(true)} /> : <Text style={ui.muted}>{t(locale, allowed === "on" ? "settings.remindersOn" : "settings.remindersOff")}</Text>}
      {allowed === "on" && <>
        {/* With push the server keeps them, so this phone has none of its own to count. */}
        {!pushToken && waiting !== null && <Text style={ui.label}>{waiting ? t(locale, "settings.waiting", { count: waiting }) : t(locale, "settings.noneWaiting")}</Text>}
        <Text style={ui.muted}>{t(locale, "settings.remindersHow")}</Text>
        <Button kind="soft" title={t(locale, "settings.test")} onPress={() => { showTest(locale).then((ok) => { if (!ok) check(); }, () => check()); }} />
      </>}
      {allowed === "off" && <Button ghost title={t(locale, "settings.phoneSettings")} onPress={() => { Linking.openSettings(); }} />}
    </View>
  );
}
