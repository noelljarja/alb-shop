/**
 * The AI category review queue (see worker/categorize.ts). Deliberately small: only what the keyword
 * rules cannot settle is ever sent, and each item is looked at once.
 *
 *  - Shop categories the rules could not map, or whose product names often contradict their mapping.
 *    Reviewed once (ai_checked_at); admin mappings are never sent.
 *  - Products in a mixed shop category whose name the rules cannot read. Answered once:
 *    ai_category_id holds the answer, or 0 for "none of the categories".
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { resolveProductCategory } from "@/shared/categorize";
import type { z } from "zod";
import type { categoryReviewRequest } from "@/shared/api";
import { getCategoryResolver, invalidateCategorizer } from "./categories";
import { syncProductCategories } from "./shops";

const MAX_CATEGORIES = 60;
const MAX_PRODUCTS = 200;
/** Share of contradicting product names that queues a mapped shop category. */
const CONFLICT_SHARE = 0.3;
const MIN_PRODUCTS = 5;

export async function getReviewQueue() {
  const cats = await db
    .select({ id: schema.categories.id, parentId: schema.categories.parentId, nameEn: schema.categories.nameEn, nameSq: schema.categories.nameSq })
    .from(schema.categories)
    .orderBy(schema.categories.sort);

  const [shopCats] = (await db.execute(sql`
    SELECT sc.id, sc.path, s.name AS shop, COUNT(p.id) AS n, sc.conflicts, sc.mapped_category_id AS mapped
    FROM shop_categories sc
    JOIN shops s ON s.id = sc.shop_id
    JOIN products p ON p.shop_category_id = sc.id AND p.active = 1
    WHERE sc.ai_checked_at IS NULL AND (sc.mapping_source IS NULL OR sc.mapping_source <> 'admin')
    GROUP BY sc.id
    HAVING n >= ${MIN_PRODUCTS} AND (mapped IS NULL OR sc.conflicts >= n * ${CONFLICT_SHARE})
    ORDER BY n DESC
    LIMIT ${MAX_CATEGORIES}`)) as unknown as [{ id: number; path: string; shop: string; n: number; conflicts: number; mapped: number | null }[]];

  const samples = new Map<number, string[]>();
  if (shopCats.length) {
    const [rows] = (await db.execute(sql`
      SELECT shop_category_id AS sc, name FROM (
        SELECT shop_category_id, name, ROW_NUMBER() OVER (PARTITION BY shop_category_id ORDER BY RAND()) AS rn
        FROM products WHERE active = 1 AND shop_category_id IN (${sql.join(shopCats.map((c) => sql`${c.id}`), sql`, `)})
      ) t WHERE rn <= 6`)) as unknown as [{ sc: number; name: string }[]];
    for (const r of rows) samples.set(r.sc, [...(samples.get(r.sc) ?? []), r.name.slice(0, 120)]);
  }

  // Products in mixed shop categories that the rules cannot place by name.
  const { categorizer, noVetoTops } = await getCategoryResolver();
  const candidates = await db
    .select({ id: schema.products.id, name: schema.products.name, shop: schema.shops.name })
    .from(schema.products)
    .innerJoin(schema.shopCategories, eq(schema.shopCategories.id, schema.products.shopCategoryId))
    .innerJoin(schema.shops, eq(schema.shops.id, schema.products.shopId))
    .where(and(eq(schema.shopCategories.mixed, true), eq(schema.products.active, true), sql`${schema.products.aiCategoryId} IS NULL`))
    .limit(MAX_PRODUCTS * 10);
  const products = candidates
    .filter((p) => resolveProductCategory(categorizer, { mapped: null, name: p.name }, noVetoTops).categoryId == null)
    .slice(0, MAX_PRODUCTS)
    .map((p) => ({ id: p.id, name: p.name.slice(0, 160), shop: p.shop }));

  return {
    categories: cats.map((c) => ({ id: c.id, parentId: c.parentId, name: `${c.nameEn} / ${c.nameSq}` })),
    shopCategories: shopCats.map((c) => ({ id: c.id, shop: c.shop, path: c.path, products: Number(c.n), samples: samples.get(c.id) ?? [] })),
    products,
  };
}

export async function applyReview(input: z.output<typeof categoryReviewRequest>) {
  const valid = new Set((await db.select({ id: schema.categories.id }).from(schema.categories)).map((c) => c.id));
  const ok = (id: number | null) => (id != null && valid.has(id) ? id : null);

  const touched: number[] = [];
  for (const c of input.categories) {
    const categoryId = ok(c.categoryId);
    await db
      .update(schema.shopCategories)
      .set({
        aiCheckedAt: sql`NOW()`,
        mixed: c.mixed,
        ...(categoryId ? { mappedCategoryId: categoryId, mappingSource: "ai" as const } : {}),
      })
      // Admin decisions are never overwritten.
      .where(and(eq(schema.shopCategories.id, c.id), sql`(${schema.shopCategories.mappingSource} IS NULL OR ${schema.shopCategories.mappingSource} <> 'admin')`));
    touched.push(c.id);
  }

  // 0 = "the AI looked and found no fitting category": not asked again, rules decide.
  const byAnswer = new Map<number, number[]>();
  for (const p of input.products) {
    const answer = ok(p.categoryId) ?? 0;
    byAnswer.set(answer, [...(byAnswer.get(answer) ?? []), p.id]);
  }
  for (const [answer, ids] of byAnswer) {
    await db.update(schema.products).set({ aiCategoryId: answer }).where(inArray(schema.products.id, ids));
  }

  invalidateCategorizer();
  const productScIds = input.products.length
    ? (await db.selectDistinct({ sc: schema.products.shopCategoryId }).from(schema.products).where(inArray(schema.products.id, input.products.map((p) => p.id)))).flatMap((r) => (r.sc ? [r.sc] : []))
    : [];
  const scope = [...new Set([...touched, ...productScIds])];
  const changed = scope.length ? await syncProductCategories(undefined, scope) : 0;
  return { categories: touched.length, products: input.products.length, changed };
}
