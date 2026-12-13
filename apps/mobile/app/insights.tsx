import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  ageBuckets, formatMoney, listAccountTransactions, listDebts, monthlySeries, summarize, t, topContacts,
  type AccountTxRow, type DebtRow,
} from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { C, ui } from "../lib/theme";
import { Button } from "../components/Button";

const AGE_COLORS = { current: "#4338CA", d1to30: "#9FB0F9", d31to60: "#F59E0B", d60plus: "#C2410C" } as const;

export default function Insights() {
  const { account, locale, version } = useApp();
  const [debts, setDebts] = useState<DebtRow[] | null>(null);
  const [txs, setTxs] = useState<AccountTxRow[]>([]);

  useEffect(() => {
    if (!supabase || !account) return;
    const since = new Date();
    since.setMonth(since.getMonth() - 6, 1);
    Promise.all([listDebts(supabase, account.id), listAccountTransactions(supabase, account.id, since.toISOString())])
      .then(([d, tx]) => { setDebts(d); setTxs(tx); })
      .catch(() => setDebts([]));
  }, [account, version]);

  if (!account || !debts) return <SafeAreaView style={[ui.screen, { justifyContent: "center" }]}><ActivityIndicator color={C.primary} /></SafeAreaView>;
  const money = (v: number) => formatMoney(v, account.currency, locale);
  const series = monthlySeries(txs);
  const max = Math.max(1, ...series.flatMap((p) => [p.added, p.collected]));
  const ages = ageBuckets(debts);
  const ageTotal = Object.values(ages).reduce((a, b) => a + b, 0);
  const top = topContacts(debts);
  const sum = summarize(debts);
  const month = (m: string) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(m + "-15"));

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content}>
        <Button ghost title={t(locale, "common.back")} onPress={() => router.back()} />
        <Text style={ui.h1}>{t(locale, "nav.insights")}</Text>
        <View style={[ui.card, { backgroundColor: sum.overdueCount ? C.overdueBg : C.paidBg }]}>
          <Text style={{ color: C.ink, lineHeight: 20, textAlign: "left" }}>
            {sum.overdueCount > 0 ? t(locale, "ins.overdueTip", { count: sum.overdueCount, amount: money(sum.overdue) }) : t(locale, "ins.allGood")}
          </Text>
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.monthly")}</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-end", height: 140, gap: 8 }}>
            {series.map((p) => (
              <View key={p.month} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 120 }}>
                  <View style={{ width: 12, height: Math.max(2, (p.added / max) * 120), backgroundColor: C.primary, borderRadius: 3 }} />
                  <View style={{ width: 12, height: Math.max(2, (p.collected / max) * 120), backgroundColor: "#9FB0F9", borderRadius: 3 }} />
                </View>
                <Text style={{ fontSize: 11, color: C.muted }}>{month(p.month)}</Text>
              </View>
            ))}
          </View>
          <Text style={ui.muted}>■ {t(locale, "ins.added")}   ▪ {t(locale, "ins.collected")}</Text>
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.age")}</Text>
          {ageTotal > 0 && (
            <View style={{ flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 }}>
              {(Object.keys(AGE_COLORS) as (keyof typeof AGE_COLORS)[]).map((k) => ages[k] > 0 ? <View key={k} style={{ flex: ages[k], backgroundColor: AGE_COLORS[k] }} /> : null)}
            </View>
          )}
          {(Object.keys(AGE_COLORS) as (keyof typeof AGE_COLORS)[]).map((k) => (
            <View key={k} style={ui.row}>
              <Text style={ui.muted}><Text style={{ color: AGE_COLORS[k] }}>● </Text>{t(locale, `ins.${k}`)}</Text>
              <Text style={ui.label}>{money(ages[k])}</Text>
            </View>
          ))}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.top")}</Text>
          {top.top.map((c) => (
            <View key={c.name} style={ui.row}><Text style={ui.label}>{c.name}</Text><Text style={ui.label}>{money(c.balance)}</Text></View>
          ))}
          {top.top.length > 0 && <Text style={ui.muted}>{t(locale, "ins.topShare", { pct: top.sharePct })}</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
