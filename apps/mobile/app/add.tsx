import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { addDebt, t, toMinor } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { scheduleDueReminder } from "../lib/notifications";
import { ui } from "../lib/theme";
import { Field } from "../components/Field";
import { Button } from "../components/Button";

export default function AddDebt() {
  const { account, locale, bump } = useApp();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!account || !supabase) return null;
  const db = supabase;

  async function save() {
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return setError("YYYY-MM-DD");
    setBusy(true);
    setError(null);
    try {
      const id = await addDebt(db, {
        accountId: account!.id, contactName: name, contactPhone: phone,
        direction: account!.kind === "shop" ? "owed_to_me" : "i_owe",
        title, amount: minor, dueDate: due || null,
      });
      // In personal mode, also remind this phone before the due date.
      if (account!.kind === "personal" && due) {
        await scheduleDueReminder({ id, dueDate: due, currency: account!.currency }, name, minor, locale).catch(() => null);
      }
      bump();
      router.replace(`/debt/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={ui.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
          <Text style={ui.h1}>{t(locale, "debt.new")}</Text>
          <Field label={t(locale, account.kind === "shop" ? "debt.customerName" : "debt.creditorName")} value={name} onChangeText={setName} />
          <Field label={t(locale, "debt.phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label={t(locale, "debt.amount")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Field label={t(locale, "debt.dueDate")} value={due} onChangeText={setDue} placeholder="2026-12-31" keyboardType="numbers-and-punctuation" />
          <Field label={t(locale, "debt.note")} value={title} onChangeText={setTitle} />
          {error && <Text style={ui.error}>{error}</Text>}
          <Button title={t(locale, "debt.save")} onPress={save} busy={busy} disabled={!name.trim() || !amount} />
          <Button ghost title={t(locale, "debt.cancel")} onPress={() => router.back()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
