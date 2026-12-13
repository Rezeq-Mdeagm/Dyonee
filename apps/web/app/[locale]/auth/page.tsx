import { Suspense } from "react";
import { notFound } from "next/navigation";
import { isLocale } from "@dyonee/core";
import { SiteHeader } from "../../components/SiteHeader";
import { AuthForm } from "./AuthForm";

export default async function AuthPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="shell">
      <SiteHeader locale={locale} showAuth={false} />
      <main className="auth-wrap">
        <Suspense>
          <AuthForm locale={locale} />
        </Suspense>
      </main>
    </div>
  );
}
