import { useMemo, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Contact, requestPermissionsAsync } from "expo-contacts";
import {
  CURRENCIES, DEFAULT_CURRENCY, QUICK_AMOUNTS, addCharge, addDebt, currencySymbol, errorText, findContacts, formatMoney, knownContacts, localIsoDate, momentOf, onceKey, saveErrorText, t, toMinor,
  type CurrencyCode, type KnownContact,
} from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Avatar } from "../components/Avatar";
import { Field } from "../components/Field";
import { Button } from "../components/Button";
import { IconContact } from "../components/Icons";
import { Chips } from "../components/Chips";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, type Schedule } from "../components/ScheduleFields";
import { WhenField } from "../components/WhenField";

export default function AddDebt() {
  const { account, c, locale, bump, ui, toast } = useApp();
  const { debts } = useAccountData();
  const [name, setName] = useState("");
  /** the existing customer this debt is for, once picked from the list */
  const [picked, setPicked] = useState<KnownContact | null>(null);
  /** "someone else with the same name" was chosen */
  const [newPerson, setNewPerson] = useState(false);
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(localIsoDate());
  const [schedule, setSchedule] = useState<Schedule>(NO_SCHEDULE);
  const once = useRef(onceKey()).current;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Existing people, so a repeat customer is picked instead of typed again. Two people can have the same name: the phone number tells them apart.
  const contacts = useMemo(() => knownContacts(debts ?? []), [debts]);
  const { same, similar } = useMemo(() => findContacts(contacts, name), [contacts, name]);
  // One person with exactly this name is almost always who is meant.
  const match = newPerson ? null : picked ?? (same.length === 1 ? same[0]! : null);
  const choices = match || newPerson ? [] : same.length > 1 ? same : similar;
  function typeName(v: string) { setName(v); setPicked(null); setNewPerson(false); }

  if (!account || !supabase) return null;
  const db = supabase;
  const acc = account;

  const openDebt = match ? (debts ?? []).find((d) => d.contact_id === match.id && (d.status === "open" || d.balance < 0) && d.currency === currency) : undefined;

  async function createNew() {
    const minor = amount.trim() === "" ? 0 : toMinor(amount) ?? 0;
    setBusy(true); setError(null);
    try {
      const debt = {
        accountId: acc.id, contactName: match?.name ?? name, contactPhone: match ? undefined : phone, contactEmail: match ? undefined : email, contactId: match?.id ?? null,
        direction: acc.kind === "shop" ? "owed_to_me" as const : "i_owe" as const, title, amount: minor, currency, ...fromSchedule(schedule),
      };
      const id = await addDebt(db, debt, { key: once.for(debt, day), at: momentOf(day) });
      bump(); toast(t(locale, "toast.added"));
      router.replace(`/debt/${id}`);
    } catch (e) { setError(saveErrorText(locale, e)); setBusy(false); }
  }

  async function addToOpen(debtId: string) {
    setBusy(true); setError(null);
    try {
      const minor = toMinor(amount)!;
      await addCharge(db, debtId, minor, title || undefined, { key: once.for(debtId, minor, title, day), at: momentOf(day) });
      bump(); toast(t(locale, "toast.added"));
      router.replace(`/debt/${debtId}`);
    } catch (e) { setError(saveErrorText(locale, e)); setBusy(false); }
  }

  // Fill name, phone and email from the phone's contact list.
  async function pickContact() {
    try {
      const perm = await requestPermissionsAsync();
      if (!perm.granted) return Alert.alert(t(locale, "contacts.pick"), t(locale, "contacts.denied"));
      const picked = await Contact.presentPicker();
      if (!picked) return;
      const [full, phones, emails] = await Promise.all([picked.getFullName(), picked.getPhones(), picked.getEmails()]);
      if (full) typeName(full);
      const num = phones[0]?.number?.replace(/[^\d+]/g, "");
      if (num) setPhone(num);
      const mail = emails[0]?.address;
      if (mail) setEmail(mail);
    } catch (e) { setError(errorText(locale, e)); }
  }

  function save() {
    // Empty or 0 adds a new customer with nothing owed yet.
    const minor = amount.trim() === "" ? 0 : toMinor(amount);
    if (minor == null) return setError(t(locale, "common.invalidAmount"));
    if (match && minor === 0) return setError(t(locale, "add.alreadyThere", { name: match.name }));
    if (!match) return createNew();
    const money = (v: number) => formatMoney(v, currency, locale);
    const cancel = { text: t(locale, "debt.cancel"), style: "cancel" as const };
    if (openDebt) {
      Alert.alert(
        t(locale, "add.existsTitle", { name: match.name }),
        t(locale, "add.existsBody", { name: match.name, amount: money(minor), total: money(openDebt.balance + minor) }),
        [cancel, { text: t(locale, "add.addAsSeparate"), onPress: createNew }, { text: t(locale, "add.addToExisting", { name: match.name }), onPress: () => addToOpen(openDebt.id) }],
      );
    } else {
      Alert.alert(
        t(locale, "add.existsTitle", { name: match.name }),
        t(locale, "add.existsBodyNew", { name: match.name, amount: money(minor) }),
        [cancel, { text: t(locale, "add.addForThem"), onPress: createNew }],
      );
    }
  }

  return (
    <SafeAreaView style={ui.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
          <View style={ui.row}>
            <Text style={ui.h1}>{t(locale, "debt.new")}</Text>
            <Button ghost title={t(locale, "debt.cancel")} onPress={() => router.back()} />
          </View>
          <View style={ui.card}>
            <Field label={t(locale, acc.kind === "shop" ? "debt.customerName" : "debt.creditorName")} value={name} onChangeText={typeName} autoFocus maxLength={200} />
            {choices.length > 0 && (
              <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 14, overflow: "hidden" }}>
                {choices.map((p, i) => <Person key={p.id} p={p} first={i === 0} onPress={() => { setPicked(p); setName(p.name); }} />)}
                {same.length > 1 && (
                  <Pressable accessibilityRole="button" onPress={() => setNewPerson(true)} style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 14, borderTopWidth: 1, borderColor: c.line }}>
                    <Text style={{ color: c.primary, fontWeight: "600", textAlign: "left" }}>+ {t(locale, "add.otherPerson")}</Text>
                  </Pressable>
                )}
              </View>
            )}
            {match && (
              <View style={{ gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.paidBg }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Avatar name={match.name} photo={match.photo} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.paid, fontWeight: "600", textAlign: "left" }}>{t(locale, "add.existing")}</Text>
                    {match.phone ? <Text style={ui.muted}>{match.phone}</Text> : null}
                  </View>
                </View>
                <Button ghost title={t(locale, "add.otherPerson")} onPress={() => { setPicked(null); setNewPerson(true); }} />
              </View>
            )}
            {newPerson && same.length > 0 && <Text style={ui.muted}>{t(locale, "add.newPerson")}</Text>}
            {!match && <Button kind="soft" title={t(locale, "contacts.pick")} icon={<IconContact color={c.primary} size={20} />} onPress={pickContact} />}
            {!match && <Field label={t(locale, "debt.phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" maxLength={60} />}
            {!match && <Field label={t(locale, "debt.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={320} />}
          </View>
          <View style={ui.card}>
            <Text style={ui.label}>{t(locale, "settings.currency")}</Text>
            <Chips options={CURRENCIES.map((cur) => ({ value: cur, label: cur }))} value={currency} onChange={setCurrency} />
            <Field big label={t(locale, "debt.amount", { cur: currencySymbol(currency) })} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={20} placeholder="0" hint={t(locale, "add.zeroHint")} />
            <Chips options={QUICK_AMOUNTS.map((a) => ({ value: String(a / 100), label: formatMoney(a, currency, locale) }))} value={amount} onChange={setAmount} />
          </View>
          <View style={ui.card}>
            <Field label={t(locale, "debt.note")} value={title} onChangeText={setTitle} maxLength={200} />
            <WhenField value={day} onChange={setDay} />
          </View>
          <View style={ui.card}>
            <ScheduleFields value={schedule} onChange={setSchedule} />
          </View>
          {error && <Text style={ui.error}>{error}</Text>}
          <Button title={t(locale, "debt.save")} onPress={save} busy={busy} disabled={!name.trim()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Person({ p, first, onPress }: { p: KnownContact; first: boolean; onPress: () => void }) {
  const { c, ui } = useApp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, paddingHorizontal: 12, borderTopWidth: first ? 0 : 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>
      <Avatar name={p.name} photo={p.photo} size={34} />
      <View style={{ flex: 1 }}>
        <Text style={ui.label} numberOfLines={1}>{p.name}</Text>
        {p.phone ? <Text style={ui.muted}>{p.phone}</Text> : null}
      </View>
    </Pressable>
  );
}
