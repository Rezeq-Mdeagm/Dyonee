import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { currencySymbol, CURRENCIES, DEFAULT_CURRENCY, QUICK_AMOUNTS, addDebt, formatMoney, t, toMinor, type CurrencyCode } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Field } from "../components/Field";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, type Schedule } from "../components/ScheduleFields";

export default function AddDebt() {
  const { account, locale, bump, ui } = useApp();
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

  async function save() {
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    setBusy(true); setError(null);
    try {
      const id = await addDebt(db, {
        accountId: acc.id, contactName: match?.name ?? name, contactPhone: match ? undefined : phone, contactEmail: match ? undefined : email, contactId: match?.id ?? null,
        direction: acc.kind === "shop" ? "owed_to_me" : "i_owe", title, amount: minor, currency, ...fromSchedule(schedule),
      });
      bump();
      router.replace(`/debt/${id}`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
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
            {suggestions.length > 0 && <Chips options={suggestions.map((c) => ({ value: c.name, label: c.name }))} value={null} onChange={setName} />}
            {!match && <Field label={t(locale, "debt.phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" />}
            {!match && <Field label={t(locale, "debt.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />}
          </View>
          <View style={ui.card}>
            <Text style={ui.label}>{t(locale, "settings.currency")}</Text>
            <Chips options={CURRENCIES.map((cur) => ({ value: cur, label: cur }))} value={currency} onChange={setCurrency} />
            <Field big label={t(locale, "debt.amount", { cur: currencySymbol(currency) })} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            <Chips options={QUICK_AMOUNTS.map((a) => ({ value: String(a / 100), label: formatMoney(a, currency, locale) }))} value={amount} onChange={setAmount} />
          </View>
          <View style={ui.card}>
            <Field label={t(locale, "debt.note")} value={title} onChangeText={setTitle} />
          </View>
          <View style={ui.card}>
            <ScheduleFields value={schedule} onChange={setSchedule} />
          </View>
          {error && <Text style={ui.error}>{error}</Text>}
          <Button title={t(locale, "debt.save")} onPress={save} busy={busy} disabled={!name.trim() || !amount} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
