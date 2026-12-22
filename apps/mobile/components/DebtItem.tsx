import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text } from "./Text";
import { router } from "expo-router";
import { dateFormat, balanceText, daysOverdue, daysUntil, debtState, t, type DebtRow, type Locale } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Avatar } from "./Avatar";
import { IconMinus, IconPlus } from "./Icons";

/** "Due Dec 18 · 4 days left", or "Due today". */
function dueLabel(locale: Locale, due: string) {
  const left = daysUntil(due);
  if (left <= 0) return t(locale, "debt.dueTodayShort");
  const shown = dateFormat(locale, { day: "numeric", month: "short" }).format(new Date(due + "T12:00:00"));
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

/**
 * One customer in a list, with quick buttons to add to the debt or record a payment.
 * Rows share one sheet: `first` and `last` round its corners.
 */
export const DebtItem = memo(function DebtItem({ d, first, last }: { d: DebtRow; first?: boolean; last?: boolean }) {
  const { c, locale, canEdit } = useApp();
  const { st, label } = stateInfo(locale, d);
  // Settled customers are quiet so the open ones stand out.
  const closed = st === "paid" && d.balance >= 0; // customers with credit stay bright
  const state = st === "overdue" ? c.overdue : st === "soon" ? c.soon : c.muted;
  const name = d.contact?.name ?? "?";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingEnd: 10, backgroundColor: c.surface, borderTopWidth: first ? 0 : 1, borderColor: c.line,
      borderTopLeftRadius: first ? 20 : 0, borderTopRightRadius: first ? 20 : 0, borderBottomLeftRadius: last ? 20 : 0, borderBottomRightRadius: last ? 20 : 0 }}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/debt/${d.id}`)}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingStart: 14, paddingEnd: 10, minHeight: 70, opacity: pressed ? 0.6 : 1 })}>
        <Avatar name={name} photo={d.contact?.photo_path} style={closed ? { opacity: 0.55 } : undefined} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, lineHeight: 23, fontWeight: closed ? "500" : "600", color: closed ? c.muted : c.ink, textAlign: "left" }} numberOfLines={1}>{name}</Text>
          <Text style={{ fontSize: 13, lineHeight: 19, color: c.muted, textAlign: "left" }} numberOfLines={1}>
            <Text style={{ fontWeight: st === "overdue" || st === "soon" ? "600" : "400", color: state }}>{label}</Text>{d.title ? ` · ${d.title}` : ""}
          </Text>
        </View>
        <Text style={{ fontSize: 16, fontWeight: "600", color: d.balance < 0 ? c.paid : closed ? c.muted : c.debt }}>{balanceText(locale, d.balance, d.currency)}</Text>
      </Pressable>
      {canEdit && (
        // Add and pay sit together as one slim control, so names and amounts keep their room.
        <View style={{ borderRadius: 12, overflow: "hidden" }}>
          <Quick label={`${t(locale, "quick.addDebt")} · ${name}`} bg={c.primarySoft} onPress={() => router.push(`/quick?debt=${d.id}&kind=add`)}><IconPlus color={c.primary} size={17} /></Quick>
          {d.status !== "cancelled" && <Quick label={`${t(locale, "quick.payment")} · ${name}`} bg={c.paidBg} onPress={() => router.push(`/quick?debt=${d.id}&kind=pay`)}><IconMinus color={c.paid} size={17} /></Quick>}
        </View>
      )}
    </View>
  );
});

function Quick({ label, bg, onPress, children }: { label: string; bg: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: 46, height: 32, alignItems: "center", justifyContent: "center", backgroundColor: bg, opacity: pressed ? 0.6 : 1 })}>
      {children}
    </Pressable>
  );
}
