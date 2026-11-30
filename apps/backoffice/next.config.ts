import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // The browser tests build into their own folder (NEXT_DIST_DIR=.next-e2e) so they never touch
  // the dev server's .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@whitebank/ui"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
