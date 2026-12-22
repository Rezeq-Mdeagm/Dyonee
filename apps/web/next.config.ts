import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const dev = process.env.NODE_ENV === "development";
// Vercel shows its comment bar on test versions of the site, never on the real one.
const preview = process.env.VERCEL_ENV === "preview";

/**
 * What the pages may load and talk to: only this site and our Supabase project. It keeps code from other sites out, makes it
 * much harder to send debts elsewhere if something bad ever got into a page, and no other site can show Dyonee in a frame.
 * Inline scripts stay allowed: the pages are ready-made files, so they can't carry a new nonce for every visit.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}${preview ? " https://vercel.live" : ""}`,
  `style-src 'self' 'unsafe-inline'${preview ? " https://vercel.live" : ""}`,
  `img-src 'self' data: blob: ${supabaseUrl}${preview ? " https://vercel.live https://vercel.com" : ""}`,
  `font-src 'self'${preview ? " https://vercel.live https://assets.vercel.com" : ""}`,
  `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace(/^http/, "ws")}${dev ? " ws:" : ""}${preview ? " https://vercel.live wss://ws-us3.pusher.com" : ""}`,
  `frame-src ${preview ? "https://vercel.live" : "'none'"}`,
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ").replace(/ +/g, " ");

const config: NextConfig = {
  transpilePackages: ["@dyonee/core"],
  // No need to tell everyone which software and version this is.
  poweredByHeader: false,
  turbopack: {
    resolveAlias: {
      // Browsers get only the language of the page they are on (see app/components/I18n.tsx), not all four.
      "@dyonee/core/src/i18n/catalogs.ts": { browser: "@dyonee/core/src/i18n/catalogs.browser.ts" },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      // The font files never change; a new version would get a new name.
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default config;
