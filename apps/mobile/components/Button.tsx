import { ActivityIndicator, Pressable, Text } from "react-native";
import { ui } from "../lib/theme";

export function Button({ title, onPress, ghost, busy, disabled }: {
  title: string; onPress: () => void; ghost?: boolean; busy?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [ui.btn, ghost ? ui.btnGhost : ui.btnPrimary, { opacity: pressed || disabled ? 0.7 : 1 }]}
    >
      {busy ? <ActivityIndicator color={ghost ? "#12142B" : "#FFFFFF"} /> : <Text style={ghost ? ui.btnGhostText : ui.btnPrimaryText}>{title}</Text>}
    </Pressable>
  );
}
