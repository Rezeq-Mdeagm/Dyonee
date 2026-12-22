import { ar } from "./ar.ts";
import { en, type Messages } from "./en.ts";
import { he } from "./he.ts";
import { ru } from "./ru.ts";
import type { Locale } from "../types.ts";

/** Every language's texts. The website's browser code uses catalogs.browser.ts instead (see apps/web/next.config.ts). */
export const catalogs: Partial<Record<Locale, Messages>> = { ar, he, en, ru };
