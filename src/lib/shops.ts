/** Shop creation and category re-mapping, shared by the admin panel and maintenance job. */
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { domainOf, slugify } from "@/shared/normalize";
import type { AdapterConfig, Platform } from "@/shared/types";
import { resolveProductCategory } from "@/shared/categorize";
import { getCategorizer, getCategoryResolver, invalidateCategorizer } from "./categories";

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

/** Re-run the keyword rules on automatic mappings (admin and AI ones stay) and re-resolve products. */
export async function recategorizeAll(shopId?: number): Promise<{ remapped: number; products: number }> {
  invalidateCategorizer();
  const categorizer = await getCategorizer();
  const rows = await db
    .select()
    .from(schema.shopCategories)
    .where(
      and(
        or(isNull(schema.shopCategories.mappingSource), eq(schema.shopCategories.mappingSource, "auto")),
        shopId ? eq(schema.shopCategories.shopId, shopId) : undefined,
      ),
    );
  let remapped = 0;
  for (const r of rows) {
    const m = categorizer.matchPath(r.path ?? r.name);
    const next = m?.categoryId ?? null;
    if (next !== r.mappedCategoryId) {
      await db.update(schema.shopCategories).set({ mappedCategoryId: next, mappingSource: next ? "auto" : null }).where(eq(schema.shopCategories.id, r.id));
      remapped++;
    }
  }
  const products = await syncProductCategories(shopId);
  return { remapped, products };
}

/** A keyword-mapped shop category whose products mostly say otherwise is treated as mixed. */
const AUTO_MIXED_SHARE = 0.6;
const AUTO_MIXED_MIN = 10;

type ProductRow = { id: number; name: string; current: number | null; ai: number | null; sc: number | null; mapped: number | null; source: string | null; mixed: number | boolean };

/** Products in scope, 5000 at a time (keeps memory and locks small on a shared host). */
async function* productChunks(scope: ReturnType<typeof sql>) {
  let after = 0;
  for (;;) {
    const [rows] = (await db.execute(sql`
      SELECT p.id, p.name, p.category_id AS current, p.ai_category_id AS ai, p.shop_category_id AS sc,
             sc.mapped_category_id AS mapped, sc.mapping_source AS source, sc.mixed
      FROM products p LEFT JOIN shop_categories sc ON sc.id = p.shop_category_id
      WHERE p.id > ${after} ${scope}
      ORDER BY p.id LIMIT 5000`)) as unknown as [ProductRow[]];
    if (!rows.length) return;
    after = rows[rows.length - 1].id;
    yield rows;
  }
}

/**
 * Give every product its category (resolveProductCategory: AI answer, else the shop category's mapping,
 * else, or in a mixed shop category, what the name clearly says). First counts per shop category how
 * many product names contradict it: that count feeds the AI review queue, and a keyword-mapped shop
 * category that most of its names contradict is marked mixed. Returns how many products changed.
 */
export async function syncProductCategories(shopId?: number, shopCategoryIds?: number[]): Promise<number> {
  const { categorizer, noVetoTops } = await getCategoryResolver();
  const scope = sql`${shopId ? sql`AND p.shop_id = ${shopId}` : sql``}
    ${shopCategoryIds?.length ? sql`AND p.shop_category_id IN (${sql.join(shopCategoryIds.map((i) => sql`${i}`), sql`, `)})` : sql``}`;

  // Pass 1: conflicts per shop category.
  const stats = new Map<number, { total: number; conflicts: number; source: string | null; mixed: boolean }>();
  for await (const rows of productChunks(scope)) {
    for (const r of rows) {
      if (!r.sc) continue;
      const st = stats.get(r.sc) ?? { total: 0, conflicts: 0, source: r.source, mixed: Boolean(r.mixed) };
      st.total++;
      if (resolveProductCategory(categorizer, { mapped: r.mapped, name: r.name }, noVetoTops).conflict) st.conflicts++;
      stats.set(r.sc, st);
    }
  }
  for (const [id, st] of stats) {
    // The AI review and admins decide "mixed" for their own mappings; for keyword mappings the share does.
    const autoMixed = st.source !== "ai" && st.source !== "admin" ? st.total >= AUTO_MIXED_MIN && st.conflicts / st.total >= AUTO_MIXED_SHARE : st.mixed;
    await db.update(schema.shopCategories).set({ conflicts: st.conflicts, mixed: autoMixed }).where(eq(schema.shopCategories.id, id));
    st.mixed = autoMixed;
  }

  // Pass 2: categories.
  let changed = 0;
  for await (const rows of productChunks(scope)) {
    const moves = new Map<number | null, number[]>();
    for (const r of rows) {
      const mixed = r.sc ? (stats.get(r.sc)?.mixed ?? Boolean(r.mixed)) : false;
      const { categoryId } = resolveProductCategory(categorizer, { mapped: r.mapped, mixed, ai: r.ai, name: r.name }, noVetoTops);
      if (categoryId !== r.current) {
        const list = moves.get(categoryId) ?? [];
        list.push(r.id);
        moves.set(categoryId, list);
      }
    }
    for (const [categoryId, ids] of moves) {
      await db.update(schema.products).set({ categoryId }).where(inArray(schema.products.id, ids));
      changed += ids.length;
    }
  }
  return changed;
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
