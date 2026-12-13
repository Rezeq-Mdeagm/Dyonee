import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { appName, daysOverdue, formatMoney, listDebts, summarize, t, type DebtRow } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { C, ui } from "../lib/theme";
import { SignIn } from "../components/SignIn";
import { Onboarding } from "../components/Onboarding";

export default function Index() {
  const { session, accounts, account, locale, error } = useApp();
  if (!supabase) return <Center text={t(locale, "setup.missing")} />;
  if (error) return <Center text={t(locale, "common.error", { message: error })} />;
  if (session === undefined) return <Center />;
  if (!session) return <SignIn />;
  if (!accounts) return <Center />;
  if (!account) return <Onboarding />;
  return <Home />;
}

function Center({ text }: { text?: string }) {
  return (
    <SafeAreaView style={[ui.screen, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
      {text ? <Text style={ui.muted}>{text}</Text> : <ActivityIndicator color={C.primary} />}
    </SafeAreaView>
  );
}

function Home() {
  const { account, accounts, setAccountId, locale, version } = useApp();
  const [debts, setDebts] = useState<DebtRow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const acc = account!;
  const shop = acc.kind === "shop";
  const money = (v: number) => formatMoney(v, acc.currency, locale);

  const load = useCallback(async () => {
    if (!supabase) return;
    try { setDebts(await listDebts(supabase, acc.id)); setErr(null); } catch (e) { setErr((e as Error).message); }
  }, [acc.id]);
  useEffect(() => { load(); }, [load, version]);

  const sum = summarize(debts ?? []);
  const shopAcc = accounts?.find((a) => a.kind === "shop");
  const personalAcc = accounts?.find((a) => a.kind === "personal");

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 100 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={ui.row}>
          <View style={{ flex: 1 }}>
            <Text style={ui.muted}>{appName(locale)}</Text>
            <Text style={ui.h1} numberOfLines={1}>{acc.name}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t(locale, "nav.insights")} onPress={() => router.push("/insights")} style={iconBtn}><Text style={{ fontSize: 18 }}>▤</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t(locale, "nav.settings")} onPress={() => router.push("/settings")} style={iconBtn}><Text style={{ fontSize: 18 }}>⚙</Text></Pressable>
        </View>

        {shopAcc && personalAcc && (
          <View style={{ flexDirection: "row", backgroundColor: C.line, borderRadius: 14, padding: 4, gap: 4 }} accessibilityRole="tablist">
            {[shopAcc, personalAcc].map((a) => (
              <Pressable key={a.id} onPress={() => setAccountId(a.id)} accessibilityRole="tab" accessibilityState={{ selected: a.id === acc.id }}
                style={{ flex: 1, minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: a.id === acc.id ? C.surface : "transparent" }}>
                <Text style={{ fontWeight: a.id === acc.id ? "600" : "500", color: a.id === acc.id ? C.ink : C.muted }}>{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ backgroundColor: C.ink, borderRadius: 24, padding: 20, gap: 14 }}>
          <Text style={{ color: "#C7CAE0", fontSize: 13, textAlign: "left" }}>{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</Text>
          <Text style={{ color: "#FFFFFF", fontSize: 40, fontWeight: "700", textAlign: "left" }}>{money(sum.total)}</Text>
          <View style={ui.row}>
            <Stat label={t(locale, "home.openDebts")} value={String(sum.open)} />
            <Stat label={t(locale, "home.overdue")} value={`${money(sum.overdue)} · ${sum.overdueCount}`} warn />
          </View>
        </View>

        <View style={ui.row}><Text style={ui.h2}>{t(locale, "home.dueSoon")}</Text></View>
        {err && <Text style={ui.error}>{t(locale, "common.error", { message: err })}</Text>}
        {!debts ? <ActivityIndicator color={C.primary} /> : debts.length === 0 ? (
          <Text style={ui.muted}>{t(locale, "debt.empty")}</Text>
        ) : debts.map((d) => {
          const late = daysOverdue({ dueDate: d.due_date, status: d.status });
          return (
            <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push(`/debt/${d.id}`)}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.surface, borderRadius: 16, padding: 14, minHeight: 64 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: late > 0 ? C.overdueBg : C.soonBg, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontWeight: "700", color: C.ink }}>{(d.contact?.name ?? "?").slice(0, 1)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: "600", color: C.ink, textAlign: "left" }} numberOfLines={1}>{d.contact?.name}</Text>
                <Text style={{ fontSize: 12, fontWeight: late > 0 ? "600" : "400", color: late > 0 ? C.overdue : C.muted, textAlign: "left" }}>
                  {late > 0 ? t(locale, "home.overdueDays", { count: late }) : d.due_date ? t(locale, "debt.dueOn", { date: d.due_date }) : t(locale, "debt.noDue")}
                </Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: "700", color: C.ink }}>{money(d.balance)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable accessibilityRole="button" onPress={() => router.push("/add")}
        style={{ position: "absolute", bottom: 32, start: 20, end: 20, minHeight: 56, borderRadius: 18, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" }}>
        <Text style={ui.btnPrimaryText}>+ {t(locale, "action.addDebt")}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const iconBtn = { width: 44, height: 44, borderRadius: 14, backgroundColor: C.surface, alignItems: "center" as const, justifyContent: "center" as const };

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 12 }}>
      <Text style={{ fontSize: 11, color: warn ? "#FDBA8C" : "#C7CAE0", textAlign: "left" }}>{label}</Text>
      <Text style={{ fontSize: 16, fontWeight: "600", color: "#FFFFFF", marginTop: 2, textAlign: "left" }}>{value}</Text>
    </View>
  );
}
