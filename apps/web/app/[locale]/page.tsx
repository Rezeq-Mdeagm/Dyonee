import Link from "next/link";
import { isLocale, t } from "@dyonee/core";
import { notFound } from "next/navigation";
import { TopBar } from "./TopBar";

export default async function Landing({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="shell">
      <TopBar locale={locale} />
      <section className="hero">
        <h1>{t(locale, "web.heroTitle")}</h1>
        <p>{t(locale, "web.heroBody")}</p>
        <Link className="btn btn-primary" href={`/${locale}/dashboard`}>{t(locale, "web.getStarted")}</Link>
        <Link className="btn btn-ghost" href={`/${locale}/dashboard`}>{t(locale, "web.openDashboard")}</Link>
      </section>
    </div>
  );
}
