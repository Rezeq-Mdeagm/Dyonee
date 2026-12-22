import { Pressable, ScrollView, View } from "react-native";
import { Text } from "./Text";
import { useApp } from "../lib/app";

export function Chips<T extends string | number>({ options, value, onChange, scroll }: {
  options: { value: T; label: string }[]; value?: T | null; onChange: (v: T) => void; scroll?: boolean;
}) {
  const { ui } = useApp();
  const items = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable key={String(o.value)} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[ui.chip, on && ui.chipOn]}>
        <Text style={[ui.chipText, on && ui.chipTextOn]}>{o.label}</Text>
      </Pressable>
    );
  });
  return scroll ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">{items}</ScrollView>
  ) : (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{items}</View>
  );
}
