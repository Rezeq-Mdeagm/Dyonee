import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorText } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Text } from "./Text";

/** A short message above the bottom menu, with one button when there is something to take back. */
export function Toast() {
  const { toastMsg, toast, c, locale } = useApp();
  const insets = useSafeAreaInsets();
  if (!toastMsg) return null;
  const { text, action } = toastMsg;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", start: 16, end: 16, bottom: insets.bottom + 92, alignItems: "center" }}>
      <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 12, maxWidth: 480, minHeight: 48, paddingVertical: 6, paddingStart: 16, paddingEnd: action ? 6 : 16, borderRadius: 14, backgroundColor: c.ink, elevation: 6, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
        <Text style={{ flexShrink: 1, color: c.bg, fontSize: 15, fontWeight: "500", textAlign: "left" }}>{text}</Text>
        {action && (
          <Pressable accessibilityRole="button" onPress={() => { toast(""); action.run().catch((e) => toast(errorText(locale, e))); }}
            style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 10, justifyContent: "center", backgroundColor: c.muted, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: c.bg, fontWeight: "700", fontSize: 15 }}>{action.label}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
