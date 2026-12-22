import "../fonts.css";
import "../globals.css";
import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { LOCALES, SITE_URL, appName, isLocale, isRtl, messagesFor, t, type Locale } from "@dyonee/core";
import { I18n } from "../components/I18n";
import { themeBootScript } from "../../lib/useTheme";

// Rubik covers Latin, Hebrew, Arabic and Cyrillic, so all four languages share one look (see fonts.css).
// Only the alphabets this page needs are fetched early; the others load if a name uses them.
const ALPHABETS: Record<Locale, string[]> = { ar: ["arabic", "latin"], he: ["hebrew", "latin"], en: ["latin"], ru: ["cyrillic", "latin"] };

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f4f4f8" }, { media: "(prefers-color-scheme: dark)", color: "#0e0d1b" }],
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const name = appName(locale);
  const title = `${name} · ${t(locale, "brand.tagline")}`;
  const description = t(locale, "web.heroBody");
  return {
    metadataBase: new URL(SITE_URL),
    // Other pages only give their own name: "Sign in · Dyonee".
    title: { default: title, template: `%s · ${name}` },
    description,
    // The picture and text shown when the site is shared on WhatsApp, Facebook and others.
    openGraph: { title, description, siteName: name, type: "website", locale, images: [{ url: `/og-${locale}.png`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
    manifest: `/${locale}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: name },
    // A row of digits in a list isn't always a phone number; the real ones are links already.
    formatDetection: { telephone: false },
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
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"} suppressHydrationWarning>
      <head>
        {ALPHABETS[locale].map((a) => <link key={a} rel="preload" as="font" type="font/woff2" href={`/fonts/rubik-${a}.woff2`} crossOrigin="anonymous" />)}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: authBootScript(locale) }} />
      </head>
      <body><I18n locale={locale} messages={messagesFor(locale)}>{children}</I18n></body>
    </html>
  );
}
