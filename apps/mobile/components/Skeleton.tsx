import { View } from "react-native";
import { useApp } from "../lib/app";

/** Grey rows in place of a list while it loads for the first time. */
export function ListSkeleton() {
  const { c, ui } = useApp();
  const bar = (width: `${number}%` | number, height: number) => <View style={{ width, height, borderRadius: 7, backgroundColor: c.line }} />;
  return (
    <View style={ui.sheet} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[62, 44, 70, 52, 58].map((w, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 70, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.line }} />
          <View style={{ flex: 1, gap: 8 }}>{bar(`${w}%`, 14)}{bar(`${w / 2}%`, 11)}</View>
          {bar(60, 15)}
        </View>
      ))}
    </View>
  );
}
