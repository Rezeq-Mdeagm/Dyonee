import Link from "next/link";
import { appName, t, type Locale } from "@dyonee/core";
import { Logo } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageSelect } from "./LanguageSelect";

export function SiteHeader({ locale, showAuth = true }: { locale: Locale; showAuth?: boolean }) {
  return (
    <header className="topbar">
      <Link href={`/${locale}`} className="logo"><Logo />{appName(locale)}</Link>
      <div className="topbar-actions">
        <LanguageSelect locale={locale} />
        <ThemeToggle locale={locale} />
        {showAuth && <Link href={`/${locale}/auth`} className="btn btn-ghost btn-sm">{t(locale, "auth.signIn")}</Link>}
      </div>
    </header>
  );
}
