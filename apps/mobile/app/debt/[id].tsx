import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, I18nManager, Linking, Pressable, ScrollView, Share, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import {
  PAYMENT_METHODS, addCharge, deleteDebt, formatMoney, getDebt, recordPayment, reminderLinks, t, toMinor, updateDebt,
  type DebtRow, type PaymentMethod, type TxRow,
} from "@dyonee/core";
import { supabase } from "../../lib/supabase";
import { useApp } from "../../lib/app";
import { Field } from "../../components/Field";
import { Button } from "../../components/Button";
import { Chips } from "../../components/Chips";
import { stateInfo } from "../../components/DebtItem";
import { IconBack, IconSend, IconShare } from "../../components/Icons";

type Panel = "pay" | "add" | "edit";

export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account, locale, bump, ui, c } = useApp();
  const [data, setData] = useState<{ debt: DebtRow; txs: TxRow[] } | null>(null);
  const [panel, setPanel] = useState<Panel>("pay");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [edit, setEdit] = useState({ name: "", phone: "", title: "", due: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || !id) return;
    try {
      const d = await getDebt(supabase, id);
      setData(d);
      setEdit({ name: d.debt.contact?.name ?? "", phone: d.debt.contact?.phone ?? "", title: d.debt.title, due: d.debt.due_date ?? "" });
      if (d.debt.status === "paid") setPanel((p) => (p === "pay" ? "add" : p));
    } catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!data || !account || !supabase) {
    return <SafeAreaView style={[ui.screen, { alignItems: "center", justifyContent: "center" }]}>{error ? <Text style={ui.error}>{error}</Text> : <ActivityIndicator color={c.primary} />}</SafeAreaView>;
  }
  const db = supabase;
  const { debt, txs } = data;
  const money = (v: number) => formatMoney(v, debt.currency, locale);
  const charged = txs.filter((x) => x.kind === "charge").reduce((s, x) => s + x.amount, 0);
  const paid = Math.max(0, charged - debt.balance);
  const pct = charged > 0 ? Math.min(100, (paid / charged) * 100) : 0;
  const name = debt.contact?.name ?? "";
  const { label } = stateInfo(locale, debt);
  const links = account.kind === "shop" && debt.balance > 0
    ? reminderLinks(debt.contact?.phone, t(locale, "reminder.message", { name, from: account.name, amount: money(debt.balance) })) : null;

  async function run(fn: () => Promise<unknown>, msg: string) {
    setBusy(true); setError(null);
    try { await fn(); setAmount(""); setNote(""); setDone(msg); setTimeout(() => setDone(null), 2500); await load(); bump(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  function submit() {
    if (panel === "edit") return run(() => updateDebt(db, debt.id, { title: edit.title, dueDate: edit.due || null, contactName: edit.name, contactPhone: edit.phone }), t(locale, "toast.saved"));
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    if (panel === "pay") return run(() => recordPayment(db, debt.id, minor, method, note.trim() || undefined), t(locale, "toast.payment"));
    return run(() => addCharge(db, debt.id, minor, note.trim() || undefined), t(locale, "toast.saved"));
  }

  function askDelete() {
    Alert.alert(t(locale, "debt.delete"), t(locale, "debt.deleteConfirm"), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "debt.delete"), style: "destructive", onPress: async () => { await deleteDebt(db, debt.id); bump(); router.back(); } },
    ]);
  }

  function shareStatement() {
    const lines = [
      t(locale, "statement.header", { name, from: account!.name }),
      ...txs.slice().reverse().map((x) => `${x.occurred_at.slice(0, 10)}  ${x.kind === "payment" ? "−" : "+"}${money(x.amount)}${x.note ? `  ${x.note}` : ""}`),
      t(locale, "statement.balance", { amount: money(debt.balance) }),
    ];
    Share.share({ message: lines.join("\n") });
  }

  const panels: { value: Panel; label: string }[] = [
    ...(debt.status === "open" ? [{ value: "pay" as const, label: t(locale, "action.recordPayment") }] : []),
    { value: "add", label: t(locale, "debt.addMore") },
    { value: "edit", label: t(locale, "debt.edit") },
  ];

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <View style={ui.row}>
          <Pressable style={ui.iconBtn} accessibilityRole="button" accessibilityLabel={t(locale, "common.back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
            <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}><IconBack color={c.ink} /></View>
          </Pressable>
          <Pressable style={ui.iconBtn} accessibilityRole="button" accessibilityLabel={t(locale, "debt.share")} onPress={shareStatement}><IconShare color={c.ink} size={20} /></Pressable>
        </View>
        <View>
          <Text style={ui.h1}>{name}</Text>
          {debt.contact?.phone ? <Text style={[ui.muted, { color: c.primary }]} onPress={() => Linking.openURL(`tel:${debt.contact!.phone}`)}>{debt.contact.phone}</Text> : null}
          {debt.title ? <Text style={ui.muted}>{debt.title}</Text> : null}
        </View>

        <View style={ui.hero}>
          <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{t(locale, "debt.balance")} · {label}</Text>
          <Text style={{ fontSize: 38, fontWeight: "700", color: c.heroInk, textAlign: "left" }}>{debt.status === "paid" ? t(locale, "debt.paidInFull") : money(debt.balance)}</Text>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.15)", overflow: "hidden" }} accessibilityLabel={`${Math.round(pct)}%`}>
            <View style={{ width: `${pct}%`, height: "100%", backgroundColor: "#5EEAD4" }} />
          </View>
          <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{t(locale, "ins.paid")} {money(paid)} / {money(charged)}</Text>
        </View>

        {links && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex kind="soft" title={t(locale, "reminder.whatsapp")} icon={<IconSend color={c.primary} size={18} />} onPress={() => Linking.openURL(links.whatsapp)} />
            <Button flex ghost title={t(locale, "reminder.sms")} onPress={() => Linking.openURL(links.sms)} />
          </View>
        )}

        {done && <Text style={[ui.error, { color: c.paid, backgroundColor: c.paidBg, fontWeight: "600" }]}>✓ {done}</Text>}

        <View style={ui.card}>
          <Chips scroll options={panels} value={panel} onChange={(p) => { setPanel(p); setError(null); }} />
          {panel === "edit" ? (
            <>
              <Field label={t(locale, "col.name")} value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} />
              <Field label={t(locale, "debt.phone")} value={edit.phone} onChangeText={(v) => setEdit({ ...edit, phone: v })} keyboardType="phone-pad" />
              <Field label={t(locale, "debt.note")} value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v })} />
              <Field label={`${t(locale, "debt.dueDate")} (YYYY-MM-DD)`} value={edit.due} onChangeText={(v) => setEdit({ ...edit, due: v })} keyboardType="numbers-and-punctuation" />
            </>
          ) : (
            <>
              <Field big label={t(locale, panel === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
              {panel === "pay" && (
                <>
                  <Chips options={[{ value: String(debt.balance / 100), label: `${t(locale, "debt.payFull")} · ${money(debt.balance)}` }, { value: String(Math.round(debt.balance / 2) / 100), label: "½" }]} value={amount} onChange={setAmount} />
                  <Text style={ui.label}>{t(locale, "debt.method")}</Text>
                  <Chips options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(locale, `method.${m}`) }))} value={method} onChange={setMethod} />
                </>
              )}
              <Field label={t(locale, "tx.note")} value={note} onChangeText={setNote} placeholder={t(locale, "tx.notePlaceholder")} maxLength={200} />
            </>
          )}
          {error && <Text style={ui.error}>{error}</Text>}
          <Button title={panel === "pay" ? t(locale, "action.recordPayment") : panel === "add" ? t(locale, "debt.addMore") : t(locale, "debt.save")} onPress={submit} busy={busy}
            disabled={panel !== "edit" && !amount} />
        </View>

        <Text style={ui.h2}>{t(locale, "debt.history")}</Text>
        <View style={[ui.card, { gap: 0, paddingVertical: 4 }]}>
          {txs.map((x, i) => (
            <View key={x.id} style={[ui.row, { minHeight: 56, borderBottomWidth: i < txs.length - 1 ? 1 : 0, borderColor: c.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={ui.label}>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")}{x.method && x.kind === "payment" ? ` · ${t(locale, `method.${x.method as PaymentMethod}`)}` : ""}</Text>
                <Text style={ui.muted}>{x.occurred_at.slice(0, 10)}{x.note ? ` · ${x.note}` : ""}</Text>
              </View>
              <Text style={{ fontWeight: "700", color: x.kind === "payment" ? c.paid : c.overdue }}>{x.kind === "payment" ? "−" : "+"}{money(x.amount)}</Text>
            </View>
          ))}
        </View>
        <Button kind="danger" title={t(locale, "debt.delete")} onPress={askDelete} />
      </ScrollView>
    </SafeAreaView>
  );
}
