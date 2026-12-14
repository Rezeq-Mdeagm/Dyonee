import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState } from "react";
import { ageBuckets, currenciesIn, formatMoney, insightSummary, t, topContacts, type CurrencyCode, type InsightDebt } from "@dyonee/core";
import { Chips } from "../components/Chips";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";

export default function InsightsScreen() {
  return <Gate><Insights /></Gate>;
}

function Insights() {
  const { account, locale, ui, c } = useApp();
  const { debts: allDebts, txs: allTxs } = useAccountData(true);
  const [picked, setPicked] = useState<CurrencyCode | null>(null);
  if (!allDebts) return <SafeAreaView style={[ui.screen, { justifyContent: "center" }]}><ActivityIndicator color={c.primary} /></SafeAreaView>;
  // Different currencies are never added together: pick which one to look at.
  const used = currenciesIn([...allDebts, ...allTxs]);
  const cur = picked && used.includes(picked) ? picked : used[0]!;
  const debts = allDebts.filter((d) => d.currency === cur);
  const txs = allTxs.filter((x) => x.currency === cur);
  const money = (v: number) => formatMoney(v, cur, locale);
  const open = debts.filter((d) => d.status === "open");
  const s = insightSummary(debts, txs);
  const series = s.series;
  const shop = account!.kind === "shop";
  const vs = s.changePct === null ? t(locale, "ins.vsNone")
    : Math.abs(s.changePct) < 5 ? t(locale, "ins.vsSame")
    : t(locale, s.changePct > 0 ? "ins.vsUp" : "ins.vsDown", { pct: Math.abs(s.changePct) });
  const monthLong = (m: string) => new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date(m + "-15"));
  const list = (rows: InsightDebt[], sub: (r: InsightDebt) => string, color: string) => (
    <>
      {rows.slice(0, 5).map((r) => (
        <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push(`/debt/${r.id}`)}
          style={({ pressed }) => [ui.row, { paddingVertical: 6, opacity: pressed ? 0.6 : 1 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: c.primary, fontWeight: "700" }}>{r.name.trim().charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={ui.text} numberOfLines={1}>{r.name}</Text>
              <Text style={{ color, fontSize: 13, fontWeight: "600", textAlign: "left" }}>{sub(r)}</Text>
            </View>
          </View>
          <Text style={ui.label}>{money(r.balance)}</Text>
        </Pressable>
      ))}
      {rows.length > 5 && <Text style={ui.muted}>{t(locale, "ins.more", { count: rows.length - 5 })}</Text>}
    </>
  );
  const max = Math.max(1, ...series.flatMap((p) => [p.added, p.collected]));
  const ages = ageBuckets(open);
  const AGE = [["current", c.primary], ["d1to30", c.bar2], ["d31to60", c.amber], ["d60plus", c.overdue]] as const;
  const ageTotal = AGE.reduce((s, [k]) => s + ages[k], 0);
  const top = topContacts(open);
  const month = (m: string) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(m + "-15"));
  const dot = (color: string) => <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />;

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.content}>
        <Text style={ui.h1}>{t(locale, "nav.insights")}</Text>
        {used.length > 1 && (
          <View style={{ gap: 6 }}>
            <Text style={ui.muted}>{t(locale, "ins.currency")}</Text>
            <Chips options={used.map((u) => ({ value: u, label: u }))} value={cur} onChange={setPicked} />
          </View>
        )}
        <View style={ui.card}>
          <Text style={ui.muted}>{t(locale, "ins.glance")}</Text>
          <Text style={[ui.h1, { marginBottom: 0 }]}>{money(s.thisMonth.collected)}</Text>
          <Text style={ui.text}>{t(locale, shop ? "ins.glanceShop" : "ins.glanceMe", { collected: money(s.thisMonth.collected), added: money(s.thisMonth.added) })}</Text>
          <Text style={[ui.muted, { fontWeight: "600" }]}>{vs}</Text>
        </View>

        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={[ui.card, { flex: 1, gap: 4 }]}>
            <Text style={ui.muted}>{t(locale, "ins.owedNow")}</Text>
            <Text style={ui.h2}>{money(s.total)}</Text>
            <Text style={ui.muted}>{t(locale, "ins.owedBody", { count: s.customers })}</Text>
          </View>
          <View style={[ui.card, { flex: 1, gap: 4 }]}>
            <Text style={ui.muted}>{t(locale, "ins.paidBack")}</Text>
            <Text style={[ui.h2, { color: c.paid }]}>{s.paidBackPct === null ? "—" : `${s.paidBackPct}%`}</Text>
            <Text style={ui.muted}>{s.paidBackPct === null ? t(locale, "ins.paidBackNone") : t(locale, "ins.paidBackBody", { collected: money(s.collected6), added: money(s.added6) })}</Text>
          </View>
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, shop ? "ins.remindFirst" : "ins.payFirst")}</Text>
          {s.late.length === 0
            ? <Text style={{ color: c.paid, fontWeight: "600", textAlign: "left" }}>{t(locale, "ins.allGood")}</Text>
            : <><Text style={ui.muted}>{t(locale, "ins.remindHelp")}</Text>{list(s.late, (r) => t(locale, "ins.daysLate", { count: r.days }), c.overdue)}</>}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.thisWeek")}</Text>
          {s.soon.length === 0 ? <Text style={ui.muted}>{t(locale, "ins.nothingThisWeek")}</Text>
            : list(s.soon, (r) => r.days === 0 ? t(locale, "ins.dueToday") : t(locale, "ins.dueIn", { count: r.days }), c.amber)}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.monthly")}</Text>
          <Text style={ui.muted}>{t(locale, "ins.monthlyHelp")}</Text>
          <View style={{ flexDirection: "row", gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>{dot(c.primary)}<Text style={ui.muted}>{t(locale, "ins.added")}</Text></View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>{dot(c.bar2)}<Text style={ui.muted}>{t(locale, "ins.collected")}</Text></View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-end", height: 150, gap: 8, borderBottomWidth: 1, borderColor: c.lineStrong }}>
            {series.map((p) => (
              <View key={p.month} style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 3 }}>
                <View style={{ width: 12, height: Math.max(3, (p.added / max) * 140), backgroundColor: c.primary, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                <View style={{ width: 12, height: Math.max(3, (p.collected / max) * 140), backgroundColor: c.bar2, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {series.map((p) => <Text key={p.month} style={[ui.muted, { flex: 1, textAlign: "center", fontSize: 11 }]}>{month(p.month)}</Text>)}
          </View>
          {s.bestMonth && <Text style={ui.text}>{t(locale, "ins.best", { month: monthLong(s.bestMonth.month), amount: money(s.bestMonth.collected) })}</Text>}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.age")}</Text>
          <Text style={{ color: s.latePct > 0 ? c.overdue : c.paid, fontWeight: "600", textAlign: "left" }}>
            {s.latePct > 0 ? t(locale, "ins.lateShare", { pct: s.latePct }) : t(locale, "ins.noneLate")}
          </Text>
          {ageTotal > 0 && (
            <View style={{ flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", gap: 2 }}>
              {AGE.map(([k, color]) => ages[k] > 0 ? <View key={k} style={{ flex: ages[k], backgroundColor: color }} /> : null)}
            </View>
          )}
          {AGE.map(([k, color]) => (
            <View key={k} style={ui.row}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{dot(color)}<Text style={ui.text}>{t(locale, `ins.${k}`)}</Text></View>
              <Text style={ui.label}>{money(ages[k])}</Text>
            </View>
          ))}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.top")}</Text>
          {top.top.length === 0 ? <Text style={ui.muted}>{t(locale, "debt.empty")}</Text> : top.top.map((p) => (
            <View key={p.name} style={{ gap: 6 }}>
              <View style={ui.row}><Text style={ui.text}>{p.name}</Text><Text style={ui.label}>{money(p.balance)} · {s.total > 0 ? Math.round((p.balance / s.total) * 100) : 0}%</Text></View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden" }}>
                <View style={{ height: "100%", width: `${(p.balance / top.top[0]!.balance) * 100}%`, backgroundColor: c.primary }} />
              </View>
            </View>
          ))}
          {top.top.length > 0 && <Text style={ui.muted}>{t(locale, "ins.topShare", { pct: top.sharePct })}</Text>}
        </View>
      </ScrollView>
      <TabBar />
    </SafeAreaView>
  );
}
