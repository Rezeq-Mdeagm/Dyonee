import { notFound } from "next/navigation";
import { isLocale } from "@dyonee/core";
import { SiteHeader } from "../../components/SiteHeader";
import { ResetForm } from "./ResetForm";

export default async function ResetPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="shell">
      <SiteHeader locale={locale} showAuth={false} />
      <main className="auth-wrap"><ResetForm locale={locale} /></main>
    </div>
  );
}
