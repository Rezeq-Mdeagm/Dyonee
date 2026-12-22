import { LOCALES, appName, isLocale, isRtl, t } from "@dyonee/core";

/** What a phone needs to put Dyonee on the home screen: its name in this language, its icon, and to open without the browser's bars. */
export const dynamic = "force-static";
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

export async function GET(_: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404 });
  return Response.json({
    id: "/",
    name: appName(locale),
    short_name: appName(locale),
    description: t(locale, "brand.tagline"),
    lang: locale,
    dir: isRtl(locale) ? "rtl" : "ltr",
    start_url: `/${locale}/dashboard`,
    scope: "/",
    display: "standalone",
    background_color: "#f4f4f8",
    theme_color: "#f4f4f8",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
}
