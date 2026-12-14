import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { DUE_SOON_OPTIONS, LOCALE_LABELS, currenciesIn, daysOverdue, dueWithin, formatMoney, formatTotals, monthlySeries, summarize, sumByCurrency, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { DebtItem } from "../components/DebtItem";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";
import { LanguagePicker } from "../components/LanguagePicker";
import { InvitesCard } from "../components/InvitesCard";

export default function Index() {
  return <Gate><Home /></Gate>;
}

function greeting(locale: Parameters<typeof t>[0]) {
  const h = new Date().getHours();
  return t(locale, h < 12 ? "home.greetMorning" : h < 17 ? "home.greetAfternoon" : "home.greeting");
}

function Home() {
  const { account, accounts, setAccountId, locale, ui, c, canEdit } = useApp();
  const { debts, txs, error, reload } = useAccountData(true);
  const [refreshing, setRefreshing] = useState(false);
  const acc = account!;
  const shop = acc.kind === "shop";
  const all = debts ?? [];
  const sum = summarize(all);
  const open = all.filter((d) => d.status === "open");
  // Different currencies are never added together: one amount per currency.
  const owed = sumByCurrency(open, (d) => d.balance);
  const overdue = sumByCurrency(open.filter((d) => daysOverdue({ dueDate: d.due_date, status: "open" }) > 0), (d) => d.balance);
  const collected = currenciesIn([...all, ...txs]).map((cur) => ({ currency: cur, amount: monthlySeries(txs.filter((x) => x.currency === cur), 1)[0]!.collected }));
  const [days, setDays] = useState<number>(3);
  const pickDays = (v: number) => setDays(v); // always starts at 3 days
  const attention = dueWithin(open, days).slice(0, 8);
  const recent = all.filter((d) => !attention.includes(d)).slice(0, 5);
  const [showLang, setShowLang] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const owedLines = owed.filter((p) => p.amount !== 0);

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.content}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.primary} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
        <View style={[ui.row, { alignItems: "flex-start" }]}>
          <View style={{ flex: 1 }}>
            <Text style={ui.muted}>{greeting(locale)}</Text>
            <Text style={ui.h1} numberOfLines={1}>{acc.name}</Text>
          </View>
          <Pressable onPress={() => setShowLang((v) => !v)} accessibilityRole="button" accessibilityLabel={t(locale, "settings.language")}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface }}>
            <Text style={{ fontSize: 16 }}>🌐</Text>
            <Text style={{ color: c.ink, fontWeight: "600" }}>{LOCALE_LABELS[locale]}</Text>
          </Pressable>
        </View>
        {showLang && <View style={ui.card}><LanguagePicker /></View>}

        <Pressable onPress={() => setShowAccounts((v) => !v)} accessibilityRole="button" accessibilityLabel={t(locale, "acct.switch")}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, borderWidth: 1.5, borderColor: c.primary, backgroundColor: c.primarySoft }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.surface, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: c.primary, fontWeight: "700" }}>{acc.name.trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[ui.muted, { fontSize: 12 }]}>{t(locale, "acct.label")} · {t(locale, shop ? "mode.shop" : "mode.personal")}</Text>
            <Text style={ui.label} numberOfLines={1}>{acc.name}</Text>
          </View>
          <Text style={{ color: c.primary, fontWeight: "600" }}>{t(locale, "acct.switch")} {showAccounts ? "▴" : "▾"}</Text>
        </Pressable>
        {showAccounts && (
          <View style={[ui.card, { gap: 4 }]}>
            {(accounts ?? []).map((a) => (
              <Pressable key={a.id} accessibilityRole="button" accessibilityState={{ selected: a.id === acc.id }}
                onPress={() => { setAccountId(a.id); setShowAccounts(false); }}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, backgroundColor: a.id === acc.id ? c.primarySoft : "transparent" }}>
                <View style={{ flex: 1 }}>
                  <Text style={ui.label}>{a.name}</Text>
                  <Text style={ui.muted}>{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}{a.role !== "owner" ? ` · ${t(locale, a.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}` : ""}</Text>
                </View>
                {a.id === acc.id && <Text style={{ color: c.primary, fontWeight: "700" }}>✓</Text>}
              </Pressable>
            ))}
            <Pressable onPress={() => { setShowAccounts(false); router.push("/new-account"); }} style={{ padding: 10 }}>
              <Text style={{ color: c.primary, fontWeight: "600" }}>+ {t(locale, "settings.addAccount")}</Text>
            </Pressable>
          </View>
        )}

        <View style={ui.hero}>
          <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</Text>
          {(owedLines.length ? owedLines : owed.slice(0, 1)).map((p) => (
            <Text key={p.currency} style={{ color: "#F87171", fontSize: owedLines.length > 1 ? 28 : 40, fontWeight: "700", textAlign: "left" }}>{formatMoney(p.amount, p.currency, locale)}</Text>
          ))}
          {owed.length === 0 && <Text style={{ color: "#F87171", fontSize: 40, fontWeight: "700", textAlign: "left" }}>{formatMoney(0, "ILS", locale)}</Text>}
          <View style={ui.row}>
            <Stat label={t(locale, "home.overdue")} value={`${formatTotals(overdue, locale)} · ${sum.overdueCount}`} warn onPress={() => router.replace("/debts")} />
            <Stat label={t(locale, shop ? "dash.collectedThisMonth" : "ins.paid")} value={formatTotals(collected, locale)} good />
          </View>
        </View>

        <InvitesCard />
        {!canEdit && <Text style={[ui.error, { color: c.primary, backgroundColor: c.primarySoft, fontWeight: "600" }]}>👁 {t(locale, "share.viewOnlyNote")}</Text>}
        {canEdit && debts && debts.length > 0 && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex title={`+ ${t(locale, shop ? "action.addCustomer" : "action.addDebt")}`} onPress={() => router.push("/add")} />
            <Button flex kind="soft" title={`⚡ ${t(locale, "quick.open")}`} onPress={() => router.push("/quick")} />
          </View>
        )}

        {error && <Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>}
        {!debts ? <ActivityIndicator color={c.primary} /> : debts.length === 0 ? (
          <View style={[ui.card, { alignItems: "center", paddingVertical: 32 }]}>
            <Text style={[ui.h2, { textAlign: "center" }]}>{t(locale, "debt.empty")}</Text>
            <Text style={[ui.muted, { textAlign: "center" }]}>{t(locale, shop ? "onb.shopDesc" : "onb.personalDesc")}</Text>
            {canEdit && <Button title={`+ ${t(locale, shop ? "action.addCustomer" : "action.addDebt")}`} onPress={() => router.push("/add")} />}
          </View>
        ) : (
          <>
            <Text style={ui.h2}>{t(locale, "home.dueSoon")}</Text>
            <Chips options={DUE_SOON_OPTIONS.map((n) => ({ value: n as number, label: t(locale, "home.days", { count: n }) }))} value={days} onChange={pickDays} />
            <Text style={ui.muted}>{t(locale, "home.dueSoonHelp", { count: days })}</Text>
            {attention.length === 0 ? <Text style={ui.muted}>{t(locale, "ins.allGood")}</Text> : attention.map((d) => <DebtItem key={d.id} d={d} />)}
            <View style={ui.row}>
              <Text style={ui.h2}>{t(locale, "sort.recent")}</Text>
              <Pressable onPress={() => router.replace("/debts")} hitSlop={10}><Text style={{ color: c.primary, fontWeight: "600" }}>{t(locale, "home.seeAll")}</Text></Pressable>
            </View>
            {recent.map((d) => <DebtItem key={d.id} d={d} />)}
          </>
        )}
      </ScrollView>
      <TabBar />
    </SafeAreaView>
  );
}

function Stat({ label, value, warn, good, onPress }: { label: string; value: string; warn?: boolean; good?: boolean; onPress?: () => void }) {
  const { c } = useApp();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 12 }}>
      <Text style={{ fontSize: 11, color: warn ? "#FDBA8C" : c.heroMuted, textAlign: "left" }}>{label}</Text>
      <Text style={{ fontSize: 15, fontWeight: "600", color: good ? "#5EEAD4" : c.heroInk, marginTop: 2, textAlign: "left" }} numberOfLines={2}>{value}</Text>
    </Pressable>
  );
}
