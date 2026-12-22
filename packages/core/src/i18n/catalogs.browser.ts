import type { Messages } from "./en.ts";
import type { Locale } from "../types.ts";

/** Starts empty in the browser: the page brings only its own language, through registerMessages(). */
export const catalogs: Partial<Record<Locale, Messages>> = {};
