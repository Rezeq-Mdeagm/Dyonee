import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@dyonee/core"],
  turbopack: {
    resolveAlias: {
      // Browsers get only the language of the page they are on (see app/components/I18n.tsx), not all four.
      "@dyonee/core/src/i18n/catalogs.ts": { browser: "@dyonee/core/src/i18n/catalogs.browser.ts" },
    },
  },
  async headers() {
    // The font files never change; a new version would get a new name.
    return [{ source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default config;
