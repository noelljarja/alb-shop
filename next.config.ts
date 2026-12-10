import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Product images are hotlinked from many shops; plain <img> is used instead of next/image.
  poweredByHeader: false,
  serverExternalPackages: ["mysql2", "playwright-core"],
  experimental: {
    // Hostinger's build sandbox blocks loopback TCP, which Turbopack's default child-process
    // runtime (used for PostCSS/Tailwind) needs. Worker threads run in-process instead.
    // Note: on Node.js 24.13.1+ Next falls back to child processes, so build with Node 22 there.
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
};

export default withNextIntl(nextConfig);
