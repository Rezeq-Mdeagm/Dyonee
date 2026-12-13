import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { daysOverdue, debtState, formatMoney, t, type DebtRow, type Locale } from "@dyonee/core";
import { useApp } from "../lib/app";

export function stateInfo(locale: Locale, d: DebtRow) {
  const st = debtState(d);
  const late = daysOverdue({ dueDate: d.due_date, status: d.status });
  const label = st === "paid" ? t(locale, "debt.paidInFull")
    : late > 0 ? t(locale, "home.overdueDays", { count: late })
    : d.due_date ? t(locale, "debt.dueOn", { date: d.due_date }) : t(locale, "debt.noDue");
  return { st, label };
}

export function DebtItem({ d }: { d: DebtRow }) {
  const { c, locale } = useApp();
  const { st, label } = stateInfo(locale, d);
  const color = st === "overdue" ? c.overdue : st === "soon" ? c.soon : st === "paid" ? c.muted : c.paid;
  const bg = st === "overdue" ? c.overdueBg : st === "soon" ? c.soonBg : st === "paid" ? c.surface2 : c.paidBg;
  const name = d.contact?.name ?? "?";
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/debt/${d.id}`)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.surface, borderRadius: 18, padding: 14, minHeight: 68, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontWeight: "700", color, fontSize: 16 }}>{name.slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: c.ink, textAlign: "left" }} numberOfLines={1}>{name}</Text>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color, backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" }}>{label}</Text>
          {d.title ? <Text style={{ fontSize: 12, color: c.muted, flexShrink: 1 }} numberOfLines={1}>{d.title}</Text> : null}
        </View>
      </View>
      <Text style={{ fontSize: 16, fontWeight: "700", color: c.ink }}>{formatMoney(d.balance, d.currency, locale)}</Text>
    </Pressable>
  );
}
