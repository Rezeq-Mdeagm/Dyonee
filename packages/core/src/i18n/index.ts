import type { MessageKey, Messages, PluralForm } from "./en.ts";
// By package name, so the website can swap in the one-language version for browsers.
import { catalogs } from "@dyonee/core/src/i18n/catalogs.ts";
import { asSaveError, isOffline } from "../net.ts";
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

/**
 * Which form of a word a number takes. Arabic has five that differ here (يوم, يومان, 3 أيام, 11 يوماً, 100 يوم), Russian three.
 * Written out because React Native has no Intl.PluralRules.
 */
export function pluralForm(locale: Locale, n: number): PluralForm {
  const ten = n % 10, hundred = n % 100;
  if (locale === "ar") return n === 1 ? "one" : n === 2 ? "two" : hundred >= 3 && hundred <= 10 ? "few" : hundred >= 11 ? "many" : "other";
  if (locale === "ru") return ten === 1 && hundred !== 11 ? "one" : ten >= 2 && ten <= 4 && !(hundred >= 12 && hundred <= 14) ? "few" : "many";
  return n === 1 ? "one" : n === 2 && locale === "he" ? "two" : "other";
}

export function t(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const own = catalogs[locale] ?? catalogs.en;
  const read = (k: string): string | undefined => own?.[k as MessageKey] ?? catalogs.en?.[k as MessageKey];
  // With a count, "<key>.two" and the like win over "<key>" when the language has them.
  const n = typeof vars?.count === "number" ? vars.count : undefined;
  const template = (n === undefined ? undefined : own?.[`${key}.${pluralForm(locale, n)}` as MessageKey]) ?? read(key) ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

/** An error in the user's language: ours when it is a message key, "no internet" when nothing came back, and a plain sentence for the rest. */
export function errorText(locale: Locale, e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (m in (catalogs[locale] ?? catalogs.en ?? {})) return t(locale, m as MessageKey);
  if (isOffline(m)) return t(locale, "common.offline");
  // The database's own words are English and technical. They help us, not the person at the counter.
  console.error("Dyonee:", m);
  return t(locale, "common.unexpected");
}

/** The same for saving money, where a lost answer doesn't mean it wasn't saved. */
export const saveErrorText = (locale: Locale, e: unknown) => errorText(locale, asSaveError(e));
