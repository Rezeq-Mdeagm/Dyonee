import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ageBuckets, formatMoney, monthlySeries, summarize, t, topContacts } from "@dyonee/core";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";

export default function InsightsScreen() {
  return <Gate><Insights /></Gate>;
}

function Insights() {
  const { account, locale, ui, c } = useApp();
  const { debts, txs } = useAccountData(true);
  if (!debts) return <SafeAreaView style={[ui.screen, { justifyContent: "center" }]}><ActivityIndicator color={c.primary} /></SafeAreaView>;
  const money = (v: number) => formatMoney(v, account!.currency, locale);
  const open = debts.filter((d) => d.status === "open");
  const series = monthlySeries(txs);
  const max = Math.max(1, ...series.flatMap((p) => [p.added, p.collected]));
  const ages = ageBuckets(open);
  const AGE = [["current", c.primary], ["d1to30", c.bar2], ["d31to60", c.amber], ["d60plus", c.overdue]] as const;
  const ageTotal = AGE.reduce((s, [k]) => s + ages[k], 0);
  const top = topContacts(open);
  const sum = summarize(debts);
  const month = (m: string) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(m + "-15"));
  const dot = (color: string) => <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />;

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.content}>
        <Text style={ui.h1}>{t(locale, "nav.insights")}</Text>
        <View style={[ui.card, { backgroundColor: sum.overdueCount ? c.overdueBg : c.paidBg, borderWidth: 0 }]}>
          <Text style={{ color: sum.overdueCount ? c.overdue : c.paid, lineHeight: 21, fontWeight: "600", textAlign: "left" }}>
            {sum.overdueCount > 0 ? t(locale, "ins.overdueTip", { count: sum.overdueCount, amount: money(sum.overdue) }) : t(locale, "ins.allGood")}
          </Text>
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.monthly")}</Text>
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
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>{t(locale, "ins.age")}</Text>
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
              <View style={ui.row}><Text style={ui.text}>{p.name}</Text><Text style={ui.label}>{money(p.balance)}</Text></View>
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
