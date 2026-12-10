import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const both = (path: string) => ({
    url: `${site}${path || "/"}`,
    alternates: { languages: { sq: `${site}${path || "/"}`, en: `${site}/en${path}` } },
  });
  const [cats, shops] = await Promise.all([
    db.select({ slug: schema.categories.slug }).from(schema.categories),
    db.select({ slug: schema.shops.slug, updated: schema.shops.lastSyncedAt }).from(schema.shops).where(eq(schema.shops.status, "active")),
  ]);
  return [
    both(""),
    both("/shops"),
    both("/about"),
    ...cats.map((c) => both(`/category/${c.slug}`)),
    ...shops.map((s) => ({ ...both(`/shop/${s.slug}`), lastModified: s.updated ?? undefined })),
  ];
}
