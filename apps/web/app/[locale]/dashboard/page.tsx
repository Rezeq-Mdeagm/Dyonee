import { notFound } from "next/navigation";
import { isLocale, t } from "@dyonee/core";
import { DashboardApp } from "./DashboardApp";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? { title: t(locale, "dash.overview") } : {};
}

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <DashboardApp locale={locale} />;
}
