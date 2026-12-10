import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Product images are hotlinked from many shops; plain <img> is used instead of next/image.
  poweredByHeader: false,
  serverExternalPackages: ["mysql2", "playwright-core"],
};

export default withNextIntl(nextConfig);
