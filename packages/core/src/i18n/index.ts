import type { MessageKey, Messages } from "./en.ts";
// By package name, so the website can swap in the one-language version for browsers.
import { catalogs } from "@dyonee/core/src/i18n/catalogs.ts";
import { LOCALES, type Locale } from "../types.ts";

export type { MessageKey, Messages };

/** Adds one language's texts. Only the website's browser code needs it; everywhere else all languages are built in. */
export function registerMessages(locale: Locale, messages: Messages) {
  catalogs[locale] ??= messages;
}
/** All texts of one language, to hand to registerMessages() in the browser. */
export function messagesFor(locale: Locale): Messages {
  return catalogs[locale]!;
}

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
  const own = catalogs[locale] ?? catalogs.en;
  const read = (k: MessageKey) => own?.[k] ?? catalogs.en?.[k];
  const template = (vars?.count === 1 ? read(oneKey) : undefined) ?? read(key) ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

/** An error's message in the user's language when it is one of ours (a message key), otherwise as it came. */
export function errorText(locale: Locale, e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m in (catalogs[locale] ?? catalogs.en ?? {}) ? t(locale, m as MessageKey) : m;
}
