import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Text, TextInput } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { errorText, currencySymbol, PAYMENT_METHODS, addCharge, formatMoney, recordPayment, t, toMinor, type PaymentMethod } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Field } from "../components/Field";
import { Avatar } from "../components/Avatar";
import { Segments } from "../components/Segments";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";

type Kind = "add" | "pay";

/** Add to a debt or record a payment for any customer, without opening the customer first. */
export default function QuickEntry() {
  const { account, locale, bump, ui, c } = useApp();
  const { debts } = useAccountData();
  const params = useLocalSearchParams<{ debt?: string; kind?: string }>();
  const [q, setQ] = useState("");
  const [debtId, setDebtId] = useState<string | null>(params.debt ?? null);
  const [kind, setKind] = useState<Kind>(params.kind === "add" ? "add" : "pay");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [methodDetail, setMethodDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (debts ?? [])
      .filter((d) => !s || (d.contact?.name ?? "").toLowerCase().includes(s) || (d.contact?.phone ?? "").includes(s) || d.title.toLowerCase().includes(s))
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 8);
  }, [debts, q]);
  if (!account || !supabase) return null;
  const db = supabase;
  const debt = (debts ?? []).find((d) => d.id === debtId) ?? null;
  const canPay = !!debt; // a payment on a paid or credit customer adds to their credit
  const money = (v: number, cur = debt?.currency) => formatMoney(v, cur ?? "ILS", locale);
  const k: Kind = canPay ? kind : "add";

  function save() {
    if (!debt) return;
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    if (k === "pay" && debt.balance > 0 && minor > debt.balance) {
      const name = debt.contact?.name ?? "";
      const extra = money(minor - debt.balance);
      return Alert.alert(t(locale, "pay.overTitle", { name }), t(locale, "pay.overBody", { name, balance: money(debt.balance), amount: money(minor), extra }), [
        { text: t(locale, "pay.overFix"), style: "cancel" },
        { text: t(locale, "pay.overYes", { extra }), onPress: () => { send(minor); } },
      ]);
    }
    return send(minor);
  }

  async function send(minor: number) {
    if (!debt) return;
    setBusy(true); setError(null);
    try {
      if (k === "pay") await recordPayment(db, debt.id, minor, method, note.trim() || undefined, methodDetail.trim() || undefined);
      else await addCharge(db, debt.id, minor, note.trim() || undefined);
      bump();
      router.back();
    } catch (e) { setError(errorText(locale, e)); setBusy(false); }
  }

  const row = (d: NonNullable<typeof debt>, selected: boolean) => (
    <Pressable key={d.id} accessibilityRole="button" onPress={() => { setDebtId(selected ? null : d.id); setError(null); }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.surface, borderRadius: 16, padding: 12, minHeight: 60, borderWidth: 1, borderColor: selected ? c.primary : "transparent" }}>
      <Avatar name={d.contact?.name ?? "?"} photo={d.contact?.photo_path} size={38} />
      <View style={{ flex: 1 }}>
        <Text style={ui.label}>{d.contact?.name}</Text>
        {d.title ? <Text style={ui.muted} numberOfLines={1}>{d.title}</Text> : null}
      </View>
      <Text style={{ fontWeight: "700", color: c.ink }}>{money(d.balance, d.currency)}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={ui.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
          <View style={ui.row}>
            <Text style={ui.h1}>{t(locale, "quick.title")}</Text>
            <Button ghost title={t(locale, "debt.cancel")} onPress={() => router.back()} />
          </View>
          {debts && debts.length === 0 ? <Text style={ui.muted}>{t(locale, "quick.none")}</Text> : debt ? (
            <>
              {row(debt, true)}
              <View style={ui.card}>
                <Segments options={[{ value: "add" as Kind, label: t(locale, "quick.addDebt") }, ...(canPay ? [{ value: "pay" as Kind, label: t(locale, "quick.payment") }] : [])]} value={k} onChange={setKind} />
                <Field big autoFocus label={t(locale, k === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount", { cur: currencySymbol(debt.currency) })} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
                {k === "pay" && debt.balance > 0 && <Chips options={[{ value: String(debt.balance / 100), label: `${t(locale, "debt.payFull")} · ${money(debt.balance)}` }]} value={amount} onChange={setAmount} />}
                <Field label={t(locale, "tx.note")} value={note} onChangeText={setNote} placeholder={t(locale, "tx.notePlaceholder")} maxLength={200} />
                {k === "pay" && (
                  <>
                    <Text style={ui.label}>{t(locale, "debt.method")}</Text>
                    <Chips options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(locale, `method.${m}`) }))} value={method} onChange={setMethod} />
                    {method === "other" && <Field label={t(locale, "method.otherDetail")} value={methodDetail} onChangeText={setMethodDetail} maxLength={60} />}
                  </>
                )}
                {error && <Text style={ui.error}>{error}</Text>}
                <Button title={t(locale, k === "pay" ? "action.recordPayment" : "debt.addMore")} onPress={save} busy={busy} disabled={!amount} />
              </View>
            </>
          ) : (
            <>
              <TextInput value={q} onChangeText={setQ} placeholder={t(locale, "quick.pick")} placeholderTextColor={c.muted} autoFocus
                accessibilityLabel={t(locale, "quick.pick")} style={ui.input} />
              <View style={{ gap: 8 }}>{list.map((d) => row(d, false))}</View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
