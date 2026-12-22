"use client";

import type { ReactNode } from "react";
import { registerMessages, type Locale, type Messages } from "@dyonee/core";

/** Gives the browser the texts of this page's language, before anything inside it is drawn. */
export function I18n({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  registerMessages(locale, messages);
  return children;
}
