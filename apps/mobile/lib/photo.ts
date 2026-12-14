import { Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { SaveFormat, manipulateAsync } from "expo-image-manipulator";
import { t, type Locale } from "@dyonee/core";

/** Ask camera or gallery, let the person crop a square, and shrink it. Resolves to JPEG bytes, or null if cancelled. */
export function pickPhoto(locale: Locale, onRemove?: () => void): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    const take = async (camera: boolean) => {
      try {
        const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
        if (!perm.granted) return resolve(null);
        const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 };
        const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
        if (res.canceled || !res.assets[0]) return resolve(null);
        const small = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 320 } }], { compress: 0.8, format: SaveFormat.JPEG });
        resolve(await (await fetch(small.uri)).arrayBuffer());
      } catch { resolve(null); }
    };
    Alert.alert(t(locale, "photo.add"), undefined, [
      { text: t(locale, "photo.take"), onPress: () => take(true) },
      { text: t(locale, "photo.pick"), onPress: () => take(false) },
      ...(onRemove ? [{ text: t(locale, "photo.remove"), style: "destructive" as const, onPress: () => { onRemove(); resolve(null); } }] : []),
      { text: t(locale, "debt.cancel"), style: "cancel", onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });
}
