import "../globals.css";
import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { notFound } from "next/navigation";
import { LOCALES, SITE_URL, appName, isLocale, isRtl, t } from "@dyonee/core";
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

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const title = `${appName(locale)} · ${t(locale, "brand.tagline")}`;
  const description = t(locale, "web.heroBody");
  return {
    metadataBase: new URL(SITE_URL),
    title, description,
    // The picture and text shown when the site is shared on WhatsApp, Facebook and others.
    openGraph: { title, description, siteName: appName(locale), type: "website", locale, images: [{ url: `/og-${locale}.png`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * Coming back from Google or an email link, the sign-in arrives in the address (#access_token=...).
 * If it lands on a page that does not read it (like the home page), pass it on to the sign-in page,
 * which saves it and opens the app. Without this the sign-in was lost and you had to sign in again.
 */
function authBootScript(locale: string) {
  return `(function(){try{var h=location.hash;if(!/access_token=|error_description=/.test(h))return;var p=location.pathname;if(/\\/(auth|dashboard|admin|reset)(\\/|$)/.test(p))return;location.replace("/${locale}/auth"+h);}catch(e){}})();`;
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"} className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: authBootScript(locale) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
