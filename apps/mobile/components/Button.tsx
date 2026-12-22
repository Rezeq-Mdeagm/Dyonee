import type { ReactNode } from "react";
import { ActivityIndicator, Pressable } from "react-native";
import { Text } from "./Text";
import { useApp } from "../lib/app";

type Kind = "primary" | "ghost" | "soft" | "danger";

export function Button({ title, onPress, kind = "primary", ghost, busy, disabled, icon, flex }: {
  title: string; onPress: () => void; kind?: Kind; ghost?: boolean; busy?: boolean; disabled?: boolean; icon?: ReactNode; flex?: boolean;
}) {
  const { ui, c } = useApp();
  const k: Kind = ghost ? "ghost" : kind;
  const off = disabled && !busy && k === "primary"; // off, but still readable
  const bg = off ? c.segBg : { primary: c.action, ghost: c.surface, soft: c.primarySoft, danger: c.overdueBg }[k];
  const fg = off ? c.muted : { primary: c.actionInk, ghost: c.ink, soft: c.primary, danger: c.overdue }[k];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [ui.btn, { backgroundColor: bg, opacity: disabled && !off && !busy ? 0.6 : pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, k === "ghost" && { borderWidth: 1, borderColor: c.lineStrong }, flex && { flex: 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}<Text style={{ color: fg, fontSize: 16, fontWeight: "600", flexShrink: 1, textAlign: "center" }} numberOfLines={2}>{title}</Text></>}
    </Pressable>
  );
}
