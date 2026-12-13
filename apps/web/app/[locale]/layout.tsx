import "../globals.css";
import type { ReactNode } from "react";
import type { Viewport } from "next";
import { Rubik } from "next/font/google";
import { notFound } from "next/navigation";
import { LOCALES, appName, isLocale, isRtl, t } from "@dyonee/core";
import { themeBootScript } from "../../lib/useTheme";

// Rubik covers Latin, Hebrew, Arabic and Cyrillic, so all four languages share one look.
const font = Rubik({ subsets: ["latin", "hebrew", "arabic", "cyrillic"], variable: "--font-main", display: "swap" });

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f4f5fa" }, { media: "(prefers-color-scheme: dark)", color: "#0c0d1a" }],
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: `${appName(locale)} · ${t(locale, "brand.tagline")}`, description: t(locale, "web.heroBody") };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"} className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
