import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { debtState, formatMoney, monthlySeries, summarize, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { DebtItem } from "../components/DebtItem";
import { Button } from "../components/Button";

export default function Index() {
  return <Gate><Home /></Gate>;
}

function greeting(locale: Parameters<typeof t>[0]) {
  const h = new Date().getHours();
  return t(locale, h < 12 ? "home.greetMorning" : h < 17 ? "home.greetAfternoon" : "home.greeting");
}

function Home() {
  const { account, accounts, setAccountId, locale, ui, c } = useApp();
  const { debts, txs, error, reload } = useAccountData(true);
  const [refreshing, setRefreshing] = useState(false);
  const acc = account!;
  const shop = acc.kind === "shop";
  const money = (v: number) => formatMoney(v, acc.currency, locale);
  const sum = summarize(debts ?? []);
  const month = monthlySeries(txs, 1)[0]!;
  const attention = (debts ?? []).filter((d) => d.status === "open" && ["overdue", "soon"].includes(debtState(d)))
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "")).slice(0, 5);
  const recent = (debts ?? []).filter((d) => !attention.includes(d)).slice(0, 5);

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.content}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.primary} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
        <View>
          <Text style={ui.muted}>{greeting(locale)}</Text>
          <Text style={ui.h1} numberOfLines={1}>{acc.name}</Text>
        </View>

        {accounts && accounts.length > 1 && (
          <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 14, padding: 4, gap: 4, borderWidth: 1, borderColor: c.line }} accessibilityRole="tablist">
            {accounts.map((a) => (
              <Pressable key={a.id} onPress={() => setAccountId(a.id)} accessibilityRole="tab" accessibilityState={{ selected: a.id === acc.id }}
                style={{ flex: 1, minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: a.id === acc.id ? c.surface : "transparent" }}>
                <Text style={{ fontWeight: a.id === acc.id ? "600" : "400", color: a.id === acc.id ? c.ink : c.muted }} numberOfLines={1}>{a.name}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={ui.hero}>
          <Text style={{ color: c.heroMuted, fontSize: 13, textAlign: "left" }}>{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</Text>
          <Text style={{ color: c.heroInk, fontSize: 40, fontWeight: "700", textAlign: "left" }}>{money(sum.total)}</Text>
          <View style={ui.row}>
            <Stat label={t(locale, "home.overdue")} value={`${money(sum.overdue)} · ${sum.overdueCount}`} warn onPress={() => router.replace("/debts")} />
            <Stat label={t(locale, shop ? "dash.collectedThisMonth" : "ins.paid")} value={money(month.collected)} />
          </View>
        </View>

        {debts && debts.length > 0 && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex title={`+ ${t(locale, "action.addDebt")}`} onPress={() => router.push("/add")} />
            <Button flex kind="soft" title={`⚡ ${t(locale, "quick.open")}`} onPress={() => router.push("/quick")} />
          </View>
        )}

        {error && <Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>}
        {!debts ? <ActivityIndicator color={c.primary} /> : debts.length === 0 ? (
          <View style={[ui.card, { alignItems: "center", paddingVertical: 32 }]}>
            <Text style={[ui.h2, { textAlign: "center" }]}>{t(locale, "debt.empty")}</Text>
            <Text style={[ui.muted, { textAlign: "center" }]}>{t(locale, shop ? "onb.shopDesc" : "onb.personalDesc")}</Text>
            <Button title={`+ ${t(locale, "action.addDebt")}`} onPress={() => router.push("/add")} />
          </View>
        ) : (
          <>
            {attention.length > 0 && <Text style={ui.h2}>{t(locale, "home.dueSoon")}</Text>}
            {attention.map((d) => <DebtItem key={d.id} d={d} />)}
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

function Stat({ label, value, warn, onPress }: { label: string; value: string; warn?: boolean; onPress?: () => void }) {
  const { c } = useApp();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 12 }}>
      <Text style={{ fontSize: 11, color: warn ? "#FDBA8C" : c.heroMuted, textAlign: "left" }}>{label}</Text>
      <Text style={{ fontSize: 15, fontWeight: "600", color: c.heroInk, marginTop: 2, textAlign: "left" }} numberOfLines={1}>{value}</Text>
    </Pressable>
  );
}
