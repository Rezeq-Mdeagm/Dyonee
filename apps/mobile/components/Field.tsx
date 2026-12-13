import { Text, TextInput, View, type TextInputProps } from "react-native";
import { useApp } from "../lib/app";

export function Field({ label, hint, big, ...props }: { label: string; hint?: string; big?: boolean } & TextInputProps) {
  const { ui, c } = useApp();
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} style={[ui.input, big && { fontSize: 24, fontWeight: "700" }]} {...props} />
      {hint ? <Text style={ui.muted}>{hint}</Text> : null}
    </View>
  );
}
