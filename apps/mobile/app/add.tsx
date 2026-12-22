import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Contact, requestPermissionsAsync } from "expo-contacts";
import { errorText, currencySymbol, CURRENCIES, DEFAULT_CURRENCY, QUICK_AMOUNTS, addCharge, addDebt, formatMoney, t, toMinor, type CurrencyCode } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Field } from "../components/Field";
import { Button } from "../components/Button";
import { IconContact } from "../components/Icons";
import { Chips } from "../components/Chips";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, type Schedule } from "../components/ScheduleFields";

export default function AddDebt() {
  const { account, c, locale, bump, ui } = useApp();
  const { debts } = useAccountData();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState<Schedule>(NO_SCHEDULE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contacts = useMemo(() => {
    const map = new Map<string, { id: string; name: string; phone: string | null }>();
    for (const d of debts ?? []) if (d.contact) map.set(d.contact_id, { id: d.contact_id, name: d.contact.name, phone: d.contact.phone });
    return [...map.values()];
  }, [debts]);
  const match = contacts.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
  const suggestions = name.trim() && !match ? contacts.filter((c) => c.name.toLowerCase().includes(name.trim().toLowerCase())).slice(0, 4) : !name ? contacts.slice(0, 6) : [];

  if (!account || !supabase) return null;
  const db = supabase;
  const acc = account;

  const openDebt = match ? (debts ?? []).find((d) => d.contact_id === match.id && (d.status === "open" || d.balance < 0) && d.currency === currency) : undefined;

  async function createNew() {
    const minor = amount.trim() === "" ? 0 : toMinor(amount) ?? 0;
    setBusy(true); setError(null);
    try {
      const id = await addDebt(db, {
        accountId: acc.id, contactName: match?.name ?? name, contactPhone: match ? undefined : phone, contactEmail: match ? undefined : email, contactId: match?.id ?? null,
        direction: acc.kind === "shop" ? "owed_to_me" : "i_owe", title, amount: minor, currency, ...fromSchedule(schedule),
      });
      bump();
      router.replace(`/debt/${id}`);
    } catch (e) { setError(errorText(locale, e)); setBusy(false); }
  }

  async function addToOpen(debtId: string) {
    setBusy(true); setError(null);
    try {
      await addCharge(db, debtId, toMinor(amount)!, title || undefined);
      bump();
      router.replace(`/debt/${debtId}`);
    } catch (e) { setError(errorText(locale, e)); setBusy(false); }
  }

  // Fill name, phone and email from the phone's contact list.
  async function pickContact() {
    try {
      const perm = await requestPermissionsAsync();
      if (!perm.granted) return Alert.alert(t(locale, "contacts.pick"), t(locale, "contacts.denied"));
      const picked = await Contact.presentPicker();
      if (!picked) return;
      const [full, phones, emails] = await Promise.all([picked.getFullName(), picked.getPhones(), picked.getEmails()]);
      if (full) setName(full);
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
            <Field label={t(locale, acc.kind === "shop" ? "debt.customerName" : "debt.creditorName")} value={name} onChangeText={setName} autoFocus
              hint={match ? `✓ ${match.phone ?? ""}` : undefined} />
            <Button kind="soft" title={t(locale, "contacts.pick")} icon={<IconContact color={c.primary} size={20} />} onPress={pickContact} />
            {suggestions.length > 0 && <Chips options={suggestions.map((c) => ({ value: c.name, label: c.name }))} value={null} onChange={setName} />}
            {!match && <Field label={t(locale, "debt.phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" />}
            {!match && <Field label={t(locale, "debt.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />}
          </View>
          <View style={ui.card}>
            <Text style={ui.label}>{t(locale, "settings.currency")}</Text>
            <Chips options={CURRENCIES.map((cur) => ({ value: cur, label: cur }))} value={currency} onChange={setCurrency} />
            <Field big label={t(locale, "debt.amount", { cur: currencySymbol(currency) })} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" hint={t(locale, "add.zeroHint")} />
            <Chips options={QUICK_AMOUNTS.map((a) => ({ value: String(a / 100), label: formatMoney(a, currency, locale) }))} value={amount} onChange={setAmount} />
          </View>
          <View style={ui.card}>
            <Field label={t(locale, "debt.note")} value={title} onChangeText={setTitle} />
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
