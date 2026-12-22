import { Pressable, View } from "react-native";
import { Text } from "./Text";
import { useApp } from "../lib/app";

/** One choice out of a few short ones, side by side in one bar. */
export function Segments<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { c } = useApp();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 3, padding: 3, borderRadius: 13, backgroundColor: c.segBg }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 42, paddingHorizontal: 4, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.segOn : "transparent" }}>
            <Text style={{ fontSize: 14, fontWeight: on ? "600" : "500", color: on ? c.ink : c.muted, textAlign: "center" }} numberOfLines={2}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
