import type { MetadataRoute } from "next";
import { LOCALES, SITE_URL } from "@dyonee/core";

export default function robots(): MetadataRoute.Robots {
  // Statement pages (/s/...) are not listed here: they carry their own "noindex", and WhatsApp must be able to preview them.
  return {
    rules: { userAgent: "*", allow: "/", disallow: LOCALES.flatMap((l) => [`/${l}/dashboard`, `/${l}/admin`, `/${l}/reset`]) },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
