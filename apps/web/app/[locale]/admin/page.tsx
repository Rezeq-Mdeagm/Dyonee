import { notFound } from "next/navigation";
import { isLocale } from "@dyonee/core";
import { AdminApp } from "./AdminApp";

export const metadata = { robots: { index: false, follow: false } };

export default async function Admin({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <AdminApp locale={locale} />;
}
