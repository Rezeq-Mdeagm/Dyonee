import { Text, TextInput, View, type TextInputProps } from "react-native";
import { ui } from "../lib/theme";

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#8A8FA6" style={ui.input} {...props} />
    </View>
  );
}
