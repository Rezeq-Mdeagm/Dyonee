import { createContext, useContext } from "react";
import type { Locale } from "@dyonee/core";

export const LocaleContext = createContext<{ locale: Locale; setLocale: (l: Locale) => void }>({
  locale: "ar",
  setLocale: () => {},
});
export const useLocale = () => useContext(LocaleContext);
