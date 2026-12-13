import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { formatMoney, getDebt, recordPayment, reminderLinks, t, toMinor, type DebtRow, type TxRow } from "@dyonee/core";
import { supabase } from "../../lib/supabase";
import { useApp } from "../../lib/app";
import { C, ui } from "../../lib/theme";
import { Field } from "../../components/Field";
import { Button } from "../../components/Button";

export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account, locale, bump } = useApp();
  const [data, setData] = useState<{ debt: DebtRow; txs: TxRow[] } | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || !id) return;
    try { setData(await getDebt(supabase, id)); } catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!data || !account) {
    return <SafeAreaView style={[ui.screen, { alignItems: "center", justifyContent: "center" }]}>{error ? <Text style={ui.error}>{error}</Text> : <ActivityIndicator color={C.primary} />}</SafeAreaView>;
  }
  const { debt, txs } = data;
  const money = (v: number) => formatMoney(v, debt.currency, locale);
  const charged = txs.filter((x) => x.kind === "charge").reduce((s, x) => s + x.amount, 0);
  const paid = Math.max(0, charged - debt.balance);
  const pct = charged > 0 ? Math.min(100, (paid / charged) * 100) : 0;
  const links = account.kind === "shop" && debt.balance > 0
    ? reminderLinks(debt.contact?.phone, t(locale, "reminder.message", { name: debt.contact?.name ?? "", from: account.name, amount: money(debt.balance) }))
    : null;

  async function pay() {
    if (!supabase) return;
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    setBusy(true);
    setError(null);
    try {
      await recordPayment(supabase, debt.id, minor);
      setAmount("");
      await load();
      bump();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Button ghost title={t(locale, "common.back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        <Text style={ui.h1}>{debt.contact?.name}</Text>
        {debt.contact?.phone ? <Text style={ui.muted}>{debt.contact.phone}</Text> : null}
        {debt.title ? <Text style={ui.muted}>{debt.title}</Text> : null}

        <View style={ui.card}>
          <Text style={ui.muted}>{t(locale, "debt.balance")}</Text>
          <Text style={{ fontSize: 36, fontWeight: "700", color: C.ink, textAlign: "left" }}>{debt.status === "paid" ? t(locale, "debt.paidInFull") : money(debt.balance)}</Text>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: C.line, overflow: "hidden" }} accessibilityLabel={`${Math.round(pct)}%`}>
            <View style={{ width: `${pct}%`, height: "100%", backgroundColor: C.paid }} />
          </View>
          <Text style={ui.muted}>{t(locale, "ins.paid")} {money(paid)} / {money(charged)} · {debt.due_date ? t(locale, "debt.dueOn", { date: debt.due_date }) : t(locale, "debt.noDue")}</Text>
        </View>

        {debt.status === "open" && (
          <View style={ui.card}>
            <Field label={t(locale, "debt.paymentAmount")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            {error && <Text style={ui.error}>{error}</Text>}
            <Button title={t(locale, "action.recordPayment")} onPress={pay} busy={busy} disabled={!amount} />
            <Button ghost title={t(locale, "debt.payFull")} onPress={() => setAmount(String(debt.balance / 100))} />
          </View>
        )}

        {links && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}><Button ghost title={`${t(locale, "reminder.whatsapp")}`} onPress={() => Linking.openURL(links.whatsapp)} /></View>
            <View style={{ flex: 1 }}><Button ghost title={t(locale, "reminder.sms")} onPress={() => Linking.openURL(links.sms)} /></View>
          </View>
        )}

        <Text style={ui.h2}>{t(locale, "debt.history")}</Text>
        <View style={[ui.card, { gap: 0, paddingVertical: 4 }]}>
          {txs.map((x, i) => (
            <View key={x.id} style={[ui.row, { minHeight: 52, borderBottomWidth: i < txs.length - 1 ? 1 : 0, borderColor: "#EEF0F6" }]}>
              <View>
                <Text style={ui.label}>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")}</Text>
                <Text style={ui.muted}>{x.occurred_at.slice(0, 10)}</Text>
              </View>
              <Text style={{ fontWeight: "700", color: x.kind === "payment" ? C.paid : C.overdue }}>{x.kind === "payment" ? "−" : "+"}{money(x.amount)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
