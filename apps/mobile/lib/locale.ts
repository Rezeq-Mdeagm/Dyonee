import { I18nManager } from "react-native";
import { getLocales } from "expo-localization";
import { isRtl, matchLocale, type Locale } from "@dyonee/core";

/** The phone's language, if we support it; Arabic otherwise. */
export function deviceLocale(): Locale {
  return matchLocale(getLocales().map((l) => l.languageTag));
}

/**
 * Arabic and Hebrew need a right-to-left layout. React Native applies a
 * change of direction only after the app reloads, so call this at startup
 * and reload (expo-updates or a restart) when the user switches language.
 */
export function applyDirection(locale: Locale): boolean {
  const rtl = isRtl(locale);
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true; // reload needed
  }
  return false;
}
