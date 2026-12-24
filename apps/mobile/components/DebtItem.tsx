import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text } from "./Text";
import { router } from "expo-router";
import { balanceText, stateText, t, type DebtRow } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Avatar } from "./Avatar";
import { askRemind } from "../lib/data";
import { IconMinus, IconPlus, IconSend } from "./Icons";

/**
 * One customer in a list, with quick buttons to send a reminder, add to the debt or record a payment.
 * Rows share one sheet: `first` and `last` round its corners.
 */
export const DebtItem = memo(function DebtItem({ d, first, last }: { d: DebtRow; first?: boolean; last?: boolean }) {
  const { c, locale, canEdit, account } = useApp();
  const { st, label } = stateText(locale, d);
  // Settled customers are quiet so the open ones stand out.
  const closed = st === "paid" && d.balance >= 0; // customers with credit stay bright
  const state = st === "overdue" ? c.overdue : st === "soon" ? c.soon : c.muted;
  const name = d.contact?.name ?? "?";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingEnd: 10, backgroundColor: c.surface, borderWidth: 1, borderBottomWidth: last ? 1 : 0, borderColor: c.line,
      borderTopLeftRadius: first ? 20 : 0, borderTopRightRadius: first ? 20 : 0, borderBottomLeftRadius: last ? 20 : 0, borderBottomRightRadius: last ? 20 : 0 }}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/debt/${d.id}`)}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingStart: 14, paddingEnd: 10, minHeight: 70, opacity: pressed ? 0.6 : 1 })}>
        <Avatar name={name} photo={d.contact?.photo_path} style={closed ? { opacity: 0.65 } : undefined} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, lineHeight: 23, fontWeight: closed ? "500" : "600", color: closed ? c.muted : c.ink, textAlign: "left" }} numberOfLines={1}>{name}</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.muted, textAlign: "left" }} numberOfLines={1}>
            <Text style={{ fontWeight: st === "overdue" || st === "soon" ? "600" : "400", color: state }}>{label}</Text>{d.title ? ` · ${d.title}` : ""}
          </Text>
        </View>
        <Text style={{ fontSize: 16, fontWeight: "600", color: d.balance < 0 ? c.paid : closed || d.balance === 0 ? c.muted : c.debt }}>{balanceText(locale, d.balance, d.currency)}</Text>
      </Pressable>
      {account?.kind === "shop" && account.id === d.account_id && d.status === "open" && d.balance > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={t(locale, "reminder.title", { name })} onPress={() => askRemind(locale, account, d)}
          style={({ pressed }) => ({ width: 40, height: 64, marginEnd: 6, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.surface2, opacity: pressed ? 0.6 : 1 })}>
          <IconSend color={c.primary} size={18} />
        </Pressable>
      )}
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
