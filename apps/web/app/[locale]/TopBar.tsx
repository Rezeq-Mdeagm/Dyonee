import Link from "next/link";
import { LOCALES, LOCALE_LABELS, appName, type Locale } from "@dyonee/core";

export function TopBar({ locale, path = "" }: { locale: Locale; path?: string }) {
  return (
    <header className="topbar">
      <Link href={`/${locale}`} className="logo">
        <span className="logo-mark" aria-hidden="true">D</span>
        {appName(locale)}
      </Link>
      <nav className="langs" aria-label="Language">
        {LOCALES.map((l) => (
          <Link key={l} href={`/${l}${path}`} lang={l} aria-current={l === locale ? "page" : undefined}>
            {LOCALE_LABELS[l]}
          </Link>
        ))}
      </nav>
    </header>
  );
}
