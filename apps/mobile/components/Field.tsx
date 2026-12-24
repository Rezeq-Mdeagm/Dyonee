import { useState } from "react";
import { Pressable, View, type TextInputProps } from "react-native";
import { Text, TextInput } from "./Text";
import { latinNumbers, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { IconEye, IconEyeOff } from "./Icons";

/** A labelled text box. With `password`, the text is hidden and an eye button shows or hides it. */
export function Field({ label, hint, big, password, ...props }: { label: string; hint?: string; big?: boolean; password?: boolean } & TextInputProps) {
  const { ui, c, locale } = useApp();
  const [shown, setShown] = useState(false);
  // An Arabic keyboard types ١٢ here; show it as 12.
  const digits = props.keyboardType === "decimal-pad" || props.keyboardType === "number-pad" || props.keyboardType === "phone-pad";
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <View style={{ justifyContent: "center" }}>
        <TextInput accessibilityLabel={label} placeholderTextColor={c.placeholder}
          style={[ui.input, big && { fontSize: 24, fontWeight: "700" }, password && { paddingEnd: 52 }]}
          {...props} onChangeText={digits ? (v) => props.onChangeText?.(latinNumbers(v)) : props.onChangeText} secureTextEntry={password ? !shown : props.secureTextEntry} />
        {password && (
          <Pressable onPress={() => setShown((v) => !v)} hitSlop={8} accessibilityRole="button"
            accessibilityLabel={t(locale, shown ? "auth.hidePassword" : "auth.showPassword")} accessibilityState={{ selected: shown }}
            style={{ position: "absolute", end: 4, width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            {shown ? <IconEyeOff color={c.muted} size={22} /> : <IconEye color={c.muted} size={22} />}
          </Pressable>
        )}
      </View>
      {hint ? <Text style={ui.muted}>{hint}</Text> : null}
    </View>
  );
}
