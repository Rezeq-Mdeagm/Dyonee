import { notFound } from "next/navigation";
import { isLocale, t } from "@dyonee/core";
import { SiteHeader } from "../../components/SiteHeader";
import { AppMock } from "../../components/AppMock";
import { AuthForm } from "./AuthForm";

export default async function AuthPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="shell">
      <SiteHeader locale={locale} showAuth={false} />
      <main className="auth-split">
        <AuthForm locale={locale} />
        <div className="auth-side" aria-hidden="true">
          <p>{t(locale, "brand.tagline")}</p>
          <AppMock locale={locale} />
        </div>
      </main>
    </div>
  );
}
