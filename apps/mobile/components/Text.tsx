import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from "react-native";

/** The app's font, the same as the website. The files are built into the app (see app.json, "expo-font"). */
const font = { fontFamily: "Rubik" };

/** Use these two instead of the ones from "react-native", so every text gets the app's font. */
export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[font, style]} />;
}
export function TextInput({ style, ...props }: TextInputProps) {
  return <RNTextInput {...props} style={[font, style]} />;
}
