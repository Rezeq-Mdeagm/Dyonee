import { notFound } from "next/navigation";
import { isLocale } from "@dyonee/core";
import { DashboardApp } from "./DashboardApp";

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <DashboardApp locale={locale} />;
}
