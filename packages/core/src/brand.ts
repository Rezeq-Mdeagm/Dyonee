/**
 * The app's name lives here only, so it can be renamed in one place.
 * Arabic: ديوني ("my debts"). Latin spelling is still open.
 */
export const BRAND = {
  latin: "Dyonee",
  ar: "ديوني",
  he: "Dyonee",
  ru: "Dyonee",
} as const;

export function appName(locale: string): string {
  return (BRAND as Record<string, string>)[locale] ?? BRAND.latin;
}

export const SITE_URL = "https://dyonee.vercel.app";
