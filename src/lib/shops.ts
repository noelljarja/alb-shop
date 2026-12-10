/** Shop creation and category re-mapping, shared by the admin panel and maintenance job. */
import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { domainOf, slugify } from "@/shared/normalize";
import type { AdapterConfig, Platform } from "@/shared/types";
import { getCategorizer, invalidateCategorizer } from "./categories";

export async function uniqueSlug(name: string, excludeId?: number): Promise<string> {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; i < 100; i++) {
    const [hit] = await db.select({ id: schema.shops.id }).from(schema.shops).where(eq(schema.shops.slug, slug));
    if (!hit || hit.id === excludeId) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

export interface NewShop {
  name: string;
  url: string;
  country: "AL" | "XK" | "MK" | "ME" | "OT";
  currency: string;
  platform: Platform;
  needsBrowser?: boolean;
  logoUrl?: string | null;
  languageScore?: number | null;
  adapterConfig?: AdapterConfig | null;
  source: "seed" | "discovered" | "manual" | "suggested";
  featured?: boolean;
  detected?: boolean;
}

export async function createShop(s: NewShop): Promise<number> {
  const url = new URL(/^https?:/i.test(s.url) ? s.url : `https://${s.url}`).origin;
  const domain = domainOf(url);
  const [existing] = await db.select({ id: schema.shops.id }).from(schema.shops).where(eq(schema.shops.domain, domain));
  if (existing) return existing.id;
  const [res] = await db.insert(schema.shops).values({
    slug: await uniqueSlug(s.name),
    name: s.name.slice(0, 200),
    url,
    domain,
    country: s.country,
    currency: s.currency,
    platform: s.platform,
    needsBrowser: s.needsBrowser ?? false,
    logoUrl: s.logoUrl ?? null,
    languageScore: s.languageScore ?? null,
    adapterConfig: s.adapterConfig ?? null,
    source: s.source,
    featured: s.featured ?? false,
    status: "active",
    detectedAt: s.detected ? sql`NOW()` : null,
  });
  return (res as unknown as { insertId: number }).insertId;
}

/** Re-run automatic category mapping for non-admin mappings and push the result to products. */
export async function recategorizeAll(shopId?: number): Promise<{ remapped: number }> {
  invalidateCategorizer();
  const categorizer = await getCategorizer();
  const rows = await db
    .select()
    .from(schema.shopCategories)
    .where(and(or(isNull(schema.shopCategories.mappingSource), ne(schema.shopCategories.mappingSource, "admin")), shopId ? eq(schema.shopCategories.shopId, shopId) : undefined));
  let remapped = 0;
  for (const r of rows) {
    const m = categorizer.matchPath(r.path ?? r.name);
    const next = m?.categoryId ?? null;
    if (next !== r.mappedCategoryId) {
      await db.update(schema.shopCategories).set({ mappedCategoryId: next, mappingSource: next ? "auto" : null }).where(eq(schema.shopCategories.id, r.id));
      remapped++;
    }
  }
  await syncProductCategories(shopId);
  return { remapped };
}

/** Copy each shop category's mapping onto its products. */
export async function syncProductCategories(shopId?: number, shopCategoryIds?: number[]) {
  await db.execute(sql`
    UPDATE products p JOIN shop_categories sc ON sc.id = p.shop_category_id
    SET p.category_id = sc.mapped_category_id
    WHERE sc.mapped_category_id IS NOT NULL AND NOT (p.category_id <=> sc.mapped_category_id)
    ${shopId ? sql`AND p.shop_id = ${shopId}` : sql``}
    ${shopCategoryIds?.length ? sql`AND sc.id IN (${sql.join(shopCategoryIds.map((i) => sql`${i}`), sql`, `)})` : sql``}`);
}

export async function mapShopCategories(ids: number[], categoryId: number | null) {
  if (!ids.length) return;
  await db
    .update(schema.shopCategories)
    .set({ mappedCategoryId: categoryId, mappingSource: "admin" })
    .where(inArray(schema.shopCategories.id, ids));
  await syncProductCategories(undefined, ids);
}

export async function deleteShopCascade(id: number) {
  await db.delete(schema.products).where(eq(schema.products.shopId, id));
  await db.delete(schema.shopCategories).where(eq(schema.shopCategories.shopId, id));
  await db.delete(schema.syncRuns).where(eq(schema.syncRuns.shopId, id));
  await db.delete(schema.productClicks).where(eq(schema.productClicks.shopId, id));
  await db.delete(schema.shops).where(eq(schema.shops.id, id));
}
