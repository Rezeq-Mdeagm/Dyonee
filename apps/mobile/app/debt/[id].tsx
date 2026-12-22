import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, I18nManager, Linking, Pressable, ScrollView, Share, View } from "react-native";
import { Text } from "../../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import {
  CURRENCIES, PAYMENT_METHODS, accountPeople, addCharge, balanceText, canEditRole, currencySymbol, debtProgress, deleteContact, deleteDebt, errorText, formatDateTime, formatMoney, getDebt, getStatementLink, isolate, localIsoDate, momentOf, onceKey,
  recordPayment, remindedText, reminderDaysLeft, reminderLinks, removeContactPhoto, restoreFromTrash, saveErrorText, setContactPhoto, stateText, t, toMinor, undoTransaction, updateDebt, withStatementLink,
  type CurrencyCode, type DebtRow, type PaymentMethod, type TxRow,
} from "@dyonee/core";
import { supabase } from "../../lib/supabase";
import { useApp } from "../../lib/app";
import { remind, useAccountData } from "../../lib/data";
import { Field } from "../../components/Field";
import { Button } from "../../components/Button";
import { Chips } from "../../components/Chips";
import { Segments } from "../../components/Segments";
import { Gate } from "../../components/Gate";
import { WhenField } from "../../components/WhenField";
import { LiveStatement } from "../../components/LiveStatement";
import { Avatar } from "../../components/Avatar";
import { pickPhoto } from "../../lib/photo";
import { IconBack, IconBell, IconCamera, IconSend, IconShare, IconUndo } from "../../components/Icons";
import { NO_SCHEDULE, ScheduleFields, fromSchedule, remindLabel, toSchedule, type Schedule } from "../../components/ScheduleFields";

type Panel = "pay" | "add" | "edit";
/** A long history is drawn in parts, so the screen opens at once. */
const PART = 40;

export default function DebtRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Gate><DebtScreen key={id} id={id} /></Gate>;
}

function DebtScreen({ id }: { id: string }) {
  const { account: current, accounts, locale, bump, ui, c, toast } = useApp();
  const { debts: all, reminded } = useAccountData();
  // Open at once with what the list already knows; the history follows a moment later.
  const known = all?.find((d) => d.id === id);
  const [data, setData] = useState<{ debt: DebtRow; txs: TxRow[] } | null>(null);
  const shown = data ?? (known ? { debt: known, txs: [] as TxRow[] } : null);
  const [panel, setPanel] = useState<Panel>("add");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(localIsoDate());
  const [edit, setEdit] = useState({ name: known?.contact?.name ?? "", phone: known?.contact?.phone ?? "", email: known?.contact?.email ?? "", title: known?.title ?? "" });
  const [methodDetail, setMethodDetail] = useState("");
  const [schedule, setSchedule] = useState<Schedule>(known ? toSchedule(known) : NO_SCHEDULE);
  const [currency, setCurrency] = useState<CurrencyCode>(known?.currency ?? "ILS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** the customer's live statement link, when they have one */
  const [linkToken, setLinkToken] = useState<string | null>(null);
  /** the payment just saved, to offer a receipt for it */
  const [receipt, setReceipt] = useState<{ amount: number; balance: number } | null>(null);
  const [rows, setRows] = useState(PART);
  const once = useRef(onceKey()).current;
  // A tapped notification can be about another one of my accounts than the open one.
  const account = accounts?.find((a) => a.id === shown?.debt.account_id) ?? current;
  const canEdit = canEditRole(account?.role);

  const load = useCallback(async () => {
    if (!supabase || !id) return;
    try {
      const d = await getDebt(supabase, id);
      setData(d);
      setEdit({ name: d.debt.contact?.name ?? "", phone: d.debt.contact?.phone ?? "", email: d.debt.contact?.email ?? "", title: d.debt.title });
      setSchedule(toSchedule(d.debt));
      setCurrency(d.debt.currency);
    } catch (e) { setError(errorText(locale, e)); }
  }, [id, locale]);
  useEffect(() => { load(); }, [load]);

  // Who recorded each entry, when more than one person works in this account.
  const [people, setPeople] = useState<Record<string, string>>({});
  const accountId = account?.id;
  useEffect(() => {
    if (!supabase || !accountId) return;
    accountPeople(supabase, accountId).then((list) => {
      const members = list.filter((p) => p.user_id);
      if (members.length > 1) setPeople(Object.fromEntries(members.map((p) => [p.user_id!, p.is_me ? t(locale, "act.you") : p.email])));
    }, () => null);
  }, [accountId, locale]);

  const contactId = shown?.debt.contact_id;
  const isShop = account?.kind === "shop";
  useEffect(() => {
    if (!supabase || !contactId || !isShop) return;
    let current = true;
    // Without the link everything else still works, so a failure here stays quiet.
    getStatementLink(supabase, contactId).then((token) => { if (current) setLinkToken(token); }, () => null);
    return () => { current = false; };
  }, [contactId, isShop]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  if (!shown || !account || !supabase) {
    return <SafeAreaView style={[ui.screen, { alignItems: "center", justifyContent: "center" }]}>{error ? (
      <View style={{ gap: 14, padding: 24 }}><Text style={ui.error}>{error}</Text><Button ghost title={t(locale, "common.back")} onPress={back} /></View>
    ) : <ActivityIndicator color={c.primary} />}</SafeAreaView>;
  }
  const db = supabase;
  const { debt, txs } = shown;
  const money = (v: number) => formatMoney(v, debt.currency, locale);
  const { charged, paid, pct } = debtProgress(txs, debt.balance);
  const name = debt.contact?.name ?? "";
  const { label } = stateText(locale, debt, "full");
  const others = (all ?? []).filter((d) => d.contact_id === debt.contact_id && d.id !== debt.id);
  const sent = debt.balance > 0 ? remindedText(locale, reminded[debt.id]) : null;
  const go = (url: string) => { Linking.openURL(url).catch((e) => setError(errorText(locale, e))); };
  // An undone entry and its undo cancel out; the history shows both, the statement neither.
  const undoneIds = new Set(txs.filter((x) => x.reverses).map((x) => x.reverses!));
  const byId = new Map(txs.map((x) => [x.id, x]));
  const remindLeft = reminderDaysLeft(debt);
  const links = account.kind === "shop" && debt.balance > 0
    ? reminderLinks(debt.contact?.phone, withStatementLink(locale, t(locale, "reminder.message", { name, from: account.name, amount: money(debt.balance) }), linkToken)) : null;
  const receiptLink = receipt && isShop
    ? reminderLinks(debt.contact?.phone, withStatementLink(locale, t(locale, receipt.balance > 0 ? "receipt.message" : "receipt.messagePaid", { name, from: account.name, amount: money(receipt.amount), balance: money(receipt.balance) }), linkToken)) : null;

  async function run(fn: () => Promise<unknown>, msg: string) {
    setBusy(true); setError(null); setReceipt(null);
    try { await fn(); once.done(); setAmount(""); setNote(""); setMethodDetail(""); setDay(localIsoDate()); toast(msg); bump(); await load(); }
    catch (e) { setError(panel === "edit" ? errorText(locale, e) : saveErrorText(locale, e)); }
    finally { setBusy(false); }
  }

  function submit() {
    if (panel === "edit" && !edit.name.trim()) return setError(t(locale, "common.nameRequired"));
    if (panel === "edit") return run(() => updateDebt(db, debt.id, { title: edit.title, contactName: edit.name, contactPhone: edit.phone, contactEmail: edit.email, currency, ...fromSchedule(schedule) }), t(locale, "toast.saved"));
    const minor = toMinor(amount);
    if (!minor) return setError(t(locale, "common.invalidAmount"));
    const info = () => ({ key: once.for(panel, debt.id, minor, method, methodDetail, note, day), at: momentOf(day) });
    if (panel === "pay") {
      const pay = () => run(async () => {
        const left = await recordPayment(db, debt.id, minor, method, note.trim() || undefined, methodDetail.trim() || undefined, info());
        setReceipt({ amount: minor, balance: left });
      }, t(locale, "toast.payment"));
      if (debt.balance <= 0 || minor <= debt.balance) return pay();
      // More than they owe: keep the extra as credit, after asking.
      const extra = money(minor - debt.balance);
      return Alert.alert(t(locale, "pay.overTitle", { name }), t(locale, "pay.overBody", { name, balance: money(debt.balance), amount: money(minor), extra }), [
        { text: t(locale, "pay.overFix"), style: "cancel" },
        { text: t(locale, "pay.overYes", { extra }), onPress: () => { pay(); } },
      ]);
    }
    return run(async () => addCharge(db, debt.id, minor, note.trim() || undefined, info()), t(locale, "toast.saved"));
  }

  async function changePhoto() {
    const old = debt.contact?.photo_path ?? null;
    const bytes = await pickPhoto(locale, old ? () => { run(() => removeContactPhoto(db, debt.contact_id, old), t(locale, "toast.saved")); } : undefined);
    if (bytes) await run(() => setContactPhoto(db, account!.id, debt.contact_id, bytes, "image/jpeg", old), t(locale, "photo.saved"));
  }

  /** To the trash, with a way straight back. */
  async function remove(kind: "debt" | "customer") {
    const row = { kind, id: kind === "debt" ? debt.id : debt.contact_id };
    setBusy(true); setError(null);
    try {
      await (kind === "debt" ? deleteDebt(db, row.id) : deleteContact(db, row.id));
      bump(); back();
      toast(t(locale, "trash.moved", { name }), { label: t(locale, "tx.undo"), run: async () => { await restoreFromTrash(db, row); bump(); toast(t(locale, "trash.restored", { name })); } });
    } catch (e) { setError(errorText(locale, e)); setBusy(false); }
  }

  function askDelete() {
    Alert.alert(`${t(locale, "debt.delete")} · ${name}`, t(locale, "debt.deleteConfirm"), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "debt.delete"), style: "destructive", onPress: () => { remove("debt"); } },
    ]);
  }

  function askRemoveCustomer() {
    Alert.alert(t(locale, "cust.removeQ", { name }), t(locale, "cust.removeBody", { name, count: others.length + 1 }), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "acct.removeYes"), style: "destructive", onPress: () => { remove("customer"); } },
    ]);
  }

  function askUndo(x: TxRow) {
    Alert.alert(t(locale, "tx.undo"), t(locale, "tx.undoConfirm"), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "tx.undo"), style: "destructive", onPress: () => { run(() => undoTransaction(db, x.id), t(locale, "toast.undone")); } },
    ]);
  }

  function shareStatement() {
    const lines = [
      t(locale, "statement.header", { name, from: account!.name }),
      ...txs.slice().reverse().filter((x) => !x.reverses && !undoneIds.has(x.id)).map((x) => `${formatDateTime(locale, x.occurred_at)}  ${x.kind === "payment" ? "−" : "+"}${money(x.amount)}${x.note ? `  ${x.note}` : ""}`),
      debt.balance < 0 ? balanceText(locale, debt.balance, debt.currency) : t(locale, "statement.balance", { amount: money(debt.balance) }),
    ];
    Share.share({ message: lines.join("\n") }).catch(() => null);
  }

  const panels: { value: Panel; label: string }[] = [
    { value: "add", label: t(locale, "debt.addMore") },
    ...(debt.status !== "cancelled" ? [{ value: "pay" as const, label: t(locale, "action.recordPayment") }] : []),
    { value: "edit", label: t(locale, "debt.edit") },
  ];

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <View style={ui.row}>
          <Pressable style={ui.iconBtn} accessibilityRole="button" accessibilityLabel={t(locale, "common.back")} onPress={back}>
            <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}><IconBack color={c.ink} /></View>
          </Pressable>
          <Pressable style={ui.iconBtn} accessibilityRole="button" accessibilityLabel={t(locale, "debt.share")} disabled={!data} onPress={shareStatement}><IconShare color={c.ink} size={20} /></Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Pressable disabled={!canEdit} onPress={changePhoto} accessibilityRole="button" accessibilityLabel={t(locale, debt.contact?.photo_path ? "photo.change" : "photo.add")}>
            <Avatar name={name} photo={debt.contact?.photo_path} size={64} />
            {canEdit && <View style={{ position: "absolute", bottom: -2, right: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: c.surface, borderWidth: 1, borderColor: c.lineStrong, alignItems: "center", justifyContent: "center" }}><IconCamera color={c.muted} size={14} /></View>}
          </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={ui.h1}>{name}</Text>
          {debt.contact?.phone ? <Text style={[ui.muted, { color: c.primary }]} onPress={() => go(`tel:${debt.contact!.phone}`)}>{debt.contact.phone}</Text> : null}
          {debt.contact?.email ? <Text style={[ui.muted, { color: c.primary }]} onPress={() => go(`mailto:${debt.contact!.email}`)}>{debt.contact.email}</Text> : null}
          {debt.title ? <Text style={ui.muted}>{debt.title}</Text> : null}
        </View>
        </View>

        <View style={ui.hero}>
          <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{t(locale, "debt.balance")} · {label}</Text>
          <Text style={{ fontSize: 36, lineHeight: 46, fontWeight: "700", color: debt.balance <= 0 ? c.heroPaid : c.heroDebt, textAlign: "left" }}>{debt.balance < 0 ? balanceText(locale, debt.balance, debt.currency) : debt.status === "paid" ? t(locale, "debt.paidInFull") : money(debt.balance)}</Text>
          {debt.balance < 0 ? <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{t(locale, "debt.creditNote", { name, amount: money(-debt.balance) })}</Text> : null}
          <View style={{ height: 8, borderRadius: 4, marginVertical: 6, backgroundColor: "rgba(255,255,255,0.13)", overflow: "hidden" }} accessibilityLabel={`${Math.round(pct)}%`}>
            <View style={{ width: `${data ? pct : 0}%`, height: "100%", backgroundColor: c.heroPaid }} />
          </View>
          <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{data ? `${t(locale, "ins.paid")} ${money(paid)} / ${money(charged)}` : " "}</Text>
          {debt.due_date && debt.repeat_day ? <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>↻ {t(locale, "debt.repeatEvery", { day: debt.repeat_day })}</Text> : null}
          {debt.due_date && debt.remind_days != null ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <IconBell color={c.heroMuted} size={14} />
              <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left", flexShrink: 1 }}>{remindLabel(locale, debt.remind_days)}</Text>
            </View>
          ) : null}
        </View>

        {remindLeft != null && (
          <Text style={[ui.error, { color: c.soon, backgroundColor: c.soonBg, fontWeight: "600" }]}>{remindLeft === 0 ? t(locale, "debt.remindToday") : t(locale, "debt.remindSoon", { count: remindLeft })}</Text>
        )}

        {links && (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button flex kind="soft" title={t(locale, "reminder.whatsapp")} icon={<IconSend color={c.primary} size={18} />} onPress={() => { remind(account.id, debt.id, "whatsapp"); go(links.whatsapp); }} />
              <Button flex ghost title={t(locale, "reminder.sms")} onPress={() => { remind(account.id, debt.id, "sms"); go(links.sms); }} />
            </View>
            {sent && <Text style={ui.muted}>✓ {sent}</Text>}
          </View>
        )}

        {receiptLink && <Button kind="soft" title={t(locale, "receipt.send")} icon={<IconSend color={c.primary} size={18} />} onPress={() => { go(receiptLink.whatsapp); setReceipt(null); }} />}

        {canEdit && <View style={ui.card}>
          <Segments options={panels} value={panel} onChange={(p) => { setPanel(p); setError(null); }} />
          {panel === "edit" ? (
            <>
              <Field label={t(locale, "col.name")} maxLength={200} value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} />
              <Field label={t(locale, "debt.phone")} maxLength={60} value={edit.phone} onChangeText={(v) => setEdit({ ...edit, phone: v })} keyboardType="phone-pad" />
              <Field label={t(locale, "debt.email")} maxLength={320} value={edit.email} onChangeText={(v) => setEdit({ ...edit, email: v })} keyboardType="email-address" autoCapitalize="none" />
              <Field label={t(locale, "debt.note")} maxLength={200} value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v })} />
              <Text style={ui.label}>{t(locale, "settings.currency")}</Text>
              <Chips options={CURRENCIES.map((cur) => ({ value: cur, label: cur }))} value={currency} onChange={setCurrency} />
              {currency !== debt.currency && txs.length > 0 && <Text style={[ui.error, { color: c.soon, backgroundColor: c.soonBg }]}>{t(locale, "debt.currencyWarn", { from: money(debt.balance), to: formatMoney(debt.balance, currency, locale) })}</Text>}
              <ScheduleFields value={schedule} onChange={setSchedule} />
            </>
          ) : (
            <>
              <Field big label={t(locale, panel === "pay" ? "debt.paymentAmount" : "debt.addMoreAmount", { cur: currencySymbol(debt.currency) })} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={20} />
              {panel === "pay" && debt.balance > 0 && (
                <Chips options={[{ value: String(debt.balance / 100), label: `${t(locale, "debt.payFull")} · ${money(debt.balance)}` }, { value: String(Math.round(debt.balance / 2) / 100), label: "½" }]} value={amount} onChange={setAmount} />
              )}
              <Field label={t(locale, "tx.note")} value={note} onChangeText={setNote} placeholder={t(locale, "tx.notePlaceholder")} maxLength={200} />
              {panel === "pay" && (
                <>
                  <Text style={ui.label}>{t(locale, "debt.method")}</Text>
                  <Chips options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(locale, `method.${m}`) }))} value={method} onChange={setMethod} />
                  {method === "other" && <Field label={t(locale, "method.otherDetail")} value={methodDetail} onChangeText={setMethodDetail} maxLength={60} />}
                </>
              )}
              <WhenField value={day} onChange={setDay} />
            </>
          )}
          {error && <Text style={ui.error}>{error}</Text>}
          <Button title={panel === "pay" ? t(locale, "action.recordPayment") : panel === "add" ? t(locale, "debt.addMore") : t(locale, "debt.save")} onPress={submit} busy={busy}
            disabled={panel !== "edit" && !amount} />
        </View>}
        {!canEdit && error && <Text style={ui.error}>{error}</Text>}

        {others.length > 0 && (
          <>
            <Text style={ui.h2}>{t(locale, "debt.others", { name })}</Text>
            <View style={ui.sheet}>
              {others.map((d, i) => (
                <Pressable key={d.id} accessibilityRole="button" onPress={() => router.replace(`/debt/${d.id}`)}
                  style={({ pressed }) => [ui.row, { minHeight: 60, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={ui.label} numberOfLines={1}>{d.title || t(locale, "trash.debt")}</Text>
                    <Text style={ui.muted}>{stateText(locale, d).label}</Text>
                  </View>
                  <Text style={{ fontWeight: "600", color: d.balance < 0 ? c.paid : d.balance === 0 ? c.muted : c.debt }}>{balanceText(locale, d.balance, d.currency)}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Text style={ui.h2}>{t(locale, "debt.history")}</Text>
        <View style={[ui.card, { gap: 0, paddingVertical: 4 }]}>
          {!data && !error && <ActivityIndicator color={c.primary} style={{ marginVertical: 18 }} />}
          {txs.slice(0, rows).map((x, i) => {
            const rowStyle = [ui.row, { minHeight: 56, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderColor: c.line }];
            // Written down on a later day than it happened; and by whom, when several people work here.
            const later = x.recorded_at && localIsoDate(new Date(x.recorded_at)) !== localIsoDate(new Date(x.occurred_at)) ? t(locale, "tx.typedOn", { date: formatDateTime(locale, x.recorded_at) }) : "";
            const extra = [later, (x.created_by && people[x.created_by]) || ""].filter(Boolean).map((v) => ` · ${isolate(v)}`).join("");
            if (x.reverses) {
              const orig = byId.get(x.reverses);
              return (
                <View key={x.id} style={rowStyle}>
                  <IconUndo color={c.muted} size={18} />
                  <View style={{ flex: 1 }}>
                    <Text style={ui.label}>{t(locale, orig?.kind === "payment" ? "tx.undoPayment" : "tx.undoCharge")}</Text>
                    <Text style={ui.muted}>{formatDateTime(locale, x.occurred_at)}{orig ? ` · ${money(orig.amount)} (${formatDateTime(locale, orig.occurred_at)})` : ""}{extra}</Text>
                  </View>
                  <Text style={{ fontWeight: "700", color: c.muted }}>{x.amount > 0 ? "+" : "−"}{money(Math.abs(x.amount))}</Text>
                </View>
              );
            }
            const undone = undoneIds.has(x.id);
            const strike = undone ? { textDecorationLine: "line-through" as const, opacity: 0.6 } : null;
            return (
              <View key={x.id} style={rowStyle}>
                <View style={{ flex: 1 }}>
                  <Text style={[ui.label, strike]}>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")}{x.method && x.kind === "payment" ? ` · ${x.method === "other" && x.method_detail ? x.method_detail : t(locale, `method.${x.method as PaymentMethod}`)}` : ""}</Text>
                  <Text style={[ui.muted, strike]}>{formatDateTime(locale, x.occurred_at)}{x.note ? ` · ${isolate(x.note)}` : ""}{extra}</Text>
                </View>
                {undone ? (
                  <Text style={{ fontSize: 12, fontWeight: "600", color: c.muted, backgroundColor: c.surface2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" }}>{t(locale, "tx.undone")}</Text>
                ) : !canEdit ? null : (
                  <Pressable onPress={() => askUndo(x)} disabled={busy} accessibilityRole="button" accessibilityLabel={t(locale, "tx.undo")} hitSlop={6}
                    style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 34, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: c.lineStrong }}>
                    <IconUndo color={c.muted} size={14} /><Text style={{ fontSize: 12, fontWeight: "600", color: c.muted }}>{t(locale, "tx.undo")}</Text>
                  </Pressable>
                )}
                <Text style={[{ fontWeight: "700", color: x.kind === "payment" ? c.paid : c.debt }, strike]}>{x.kind === "payment" ? "−" : "+"}{money(x.amount)}</Text>
              </View>
            );
          })}
        </View>
        {txs.length > rows && <Button kind="soft" title={t(locale, "act.older")} onPress={() => setRows((n) => n + PART * 5)} />}
        {isShop && <LiveStatement from={account.name} canEdit={canEdit} contactId={debt.contact_id} name={name} phone={debt.contact?.phone} token={linkToken} onToken={setLinkToken} />}
        {canEdit && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex kind="danger" title={t(locale, "debt.delete")} onPress={askDelete} disabled={busy} />
            <Button flex kind="danger" title={t(locale, "cust.remove")} onPress={askRemoveCustomer} disabled={busy} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
