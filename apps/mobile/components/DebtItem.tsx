import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { balanceText, daysOverdue, daysUntil, debtState, t, type DebtRow, type Locale } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Avatar } from "./Avatar";

/** "Due Dec 18 · 4 days left", or "Due today". */
function dueLabel(locale: Locale, due: string) {
  const left = daysUntil(due);
  if (left <= 0) return t(locale, "debt.dueTodayShort");
  const shown = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(new Date(due + "T12:00:00"));
  return `${t(locale, "debt.dueOn", { date: shown })} · ${left === 1 ? t(locale, "debt.dayLeft") : t(locale, "debt.daysLeft", { count: left })}`;
}

export function stateInfo(locale: Locale, d: DebtRow) {
  const st = debtState(d);
  const late = daysOverdue({ dueDate: d.due_date, status: d.status });
  const label = st === "paid" ? t(locale, d.balance < 0 ? "debt.hasCredit" : "debt.paidInFull")
    : late > 0 ? t(locale, "home.overdueDays", { count: late })
    : d.due_date ? dueLabel(locale, d.due_date) : t(locale, "debt.noDue");
  return { st, label };
}

export function DebtItem({ d }: { d: DebtRow }) {
  const { c, locale, canEdit } = useApp();
  const { st, label } = stateInfo(locale, d);
  // Settled customers are dimmed so the open ones stand out.
  const closed = st === "paid" && d.balance >= 0; // customers with credit stay bright
  const color = st === "overdue" ? c.overdue : st === "soon" ? c.soon : st === "paid" ? c.muted : c.paid;
  const bg = st === "overdue" ? c.overdueBg : st === "soon" ? c.soonBg : st === "paid" ? c.surface2 : c.paidBg;
  const name = d.contact?.name ?? "?";
  const qb = (kind: "add" | "pay", label: string, color: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t(locale, kind === "add" ? "quick.addDebt" : "quick.payment")} · ${name}`} hitSlop={4}
      onPress={() => router.push(`/quick?debt=${d.id}&kind=${kind}`)}
      style={({ pressed }) => ({ flex: 1, minWidth: 44, minHeight: 32, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ fontSize: 18, fontWeight: "700", color }}>{label}</Text>
    </Pressable>
  );
  // Quick buttons beside the row: add to this debt, or record a payment, without opening it.
  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "stretch" }}>
    <Pressable accessibilityRole="button" onPress={() => router.push(`/debt/${d.id}`)}
      style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: closed ? "transparent" : c.surface, borderRadius: 18, padding: 14, minHeight: 68, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.8 : closed ? 0.55 : 1 })}>
      <Avatar name={name} photo={d.contact?.photo_path} bg={bg} color={color} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: c.ink, textAlign: "left" }} numberOfLines={1}>{name}</Text>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color, backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" }}>{label}</Text>
          {d.title ? <Text style={{ fontSize: 12, color: c.muted, flexShrink: 1 }} numberOfLines={1}>{d.title}</Text> : null}
        </View>
      </View>
      <Text style={{ fontSize: 16, fontWeight: "700", color: d.balance < 0 ? c.paid : closed ? c.ink : c.debt }}>{balanceText(locale, d.balance, d.currency)}</Text>
    </Pressable>
      {canEdit && (
        <View style={{ gap: 6 }}>
          {qb("add", "+", c.primary)}
          {d.status !== "cancelled" && qb("pay", "−", c.paid)}
        </View>
      )}
    </View>
  );
}
