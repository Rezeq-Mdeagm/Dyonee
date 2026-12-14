"use client";

import { usePathname, useRouter } from "next/navigation";
import { LOCALES, LOCALE_LABELS, t, type Locale } from "@dyonee/core";

/** Switches language and keeps you on the same page. */
export function LanguageSelect({ locale }: { locale: Locale }) {
  const router = useRouter();
  const path = usePathname() ?? `/${locale}`;
  return (
    <select
      className="lang-select"
      aria-label={t(locale, "settings.language")}
      value={locale}
      onChange={(e) => {
        const rest = path.split("/").slice(2).join("/");
        // full load, so the page direction (RTL/LTR) and fonts switch cleanly
        window.location.assign(`/${e.target.value}${rest ? `/${rest}` : ""}${window.location.search}${window.location.hash}`);
        router.prefetch(`/${e.target.value}`);
      }}
    >
      {LOCALES.map((l) => <option key={l} value={l} lang={l}>{LOCALE_LABELS[l]}</option>)}
    </select>
  );
}
