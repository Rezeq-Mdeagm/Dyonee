import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { useApp } from "../lib/app";

type Kind = "primary" | "ghost" | "soft" | "danger";

export function Button({ title, onPress, kind = "primary", ghost, busy, disabled, icon, flex }: {
  title: string; onPress: () => void; kind?: Kind; ghost?: boolean; busy?: boolean; disabled?: boolean; icon?: ReactNode; flex?: boolean;
}) {
  const { ui, c } = useApp();
  const k: Kind = ghost ? "ghost" : kind;
  const bg = { primary: c.primary, ghost: c.surface, soft: c.primarySoft, danger: c.overdueBg }[k];
  const fg = { primary: c.primaryInk, ghost: c.ink, soft: c.primary, danger: c.overdue }[k];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [ui.btn, { backgroundColor: bg, opacity: pressed || disabled ? 0.7 : 1 }, k === "ghost" && { borderWidth: 1.5, borderColor: c.lineStrong }, flex && { flex: 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}<Text style={{ color: fg, fontSize: 15, fontWeight: "600" }}>{title}</Text></>}
    </Pressable>
  );
}
