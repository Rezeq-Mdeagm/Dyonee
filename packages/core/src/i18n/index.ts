import { ar } from "./ar.ts";
import { en, type MessageKey, type Messages } from "./en.ts";
import { he } from "./he.ts";
import { ru } from "./ru.ts";
import { LOCALES, type Locale } from "../types.ts";

export type { MessageKey, Messages };

const catalogs: Record<Locale, Messages> = { ar, he, en, ru };

export const RTL_LOCALES: readonly Locale[] = ["ar", "he"];
export const DEFAULT_LOCALE: Locale = "ar";

export const LOCALE_LABELS: Record<Locale, string> = {
  ar: "العربية",
  he: "עברית",
  en: "English",
  ru: "Русский",
};

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function isRtl(locale: Locale): boolean {
  return RTL_LOCALES.includes(locale);
}

/** Pick the best supported locale from a list like ["he-IL", "en-US"]. */
export function matchLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0] ?? "";
    if (isLocale(base)) return base;
    if (base === "iw") return "he";
  }
  return DEFAULT_LOCALE;
}

export function t(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  // A "<key>.one" message, when there is one, is used for a count of exactly 1 ("1 debt", not "1 debts").
  const oneKey = `${key}.one` as MessageKey;
  const useOne = vars?.count === 1 && oneKey in en;
  const template = useOne ? catalogs[locale][oneKey] ?? en[oneKey] : catalogs[locale][key] ?? en[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

/** An error's message in the user's language when it is one of ours (a message key), otherwise as it came. */
export function errorText(locale: Locale, e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m in en ? t(locale, m as MessageKey) : m;
}
