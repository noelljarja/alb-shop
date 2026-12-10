import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/stats", "/api", "/out/", "/search", "/en/search"] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
