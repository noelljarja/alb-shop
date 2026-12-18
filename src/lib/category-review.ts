/**
 * The AI category review queue (see worker/categorize.ts). Every item is looked at once.
 *
 *  - Shop categories the rules could not map, or whose product names often contradict their mapping.
 *    Reviewed once (ai_checked_at); admin mappings are never sent.
 *  - Every product on show (active and in stock), once: keyword rules misread too many names ("kafe" is coffee or brown, "LED" a lamp
 *    or a screen), so the AI sorts each product by its name, shop and shop category. ai_category_id
 *    holds the answer, or 0 for "none of the categories". Most clicked and most shown products first;
 *    new products join the queue as they are synced. Until answered, the rules decide.
 */
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { z } from "zod";
import type { categoryReviewRequest } from "@/shared/api";
import { invalidateCategorizer } from "./categories";
import { syncProductCategories } from "./shops";

const MAX_CATEGORIES = 60;
const MAX_PRODUCTS = 1000;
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

  // Every product not answered yet.
  const products = (
    await db
      .select({ id: schema.products.id, name: schema.products.name, shop: schema.shops.name, path: schema.shopCategories.path })
      .from(schema.products)
      .innerJoin(schema.shops, eq(schema.shops.id, schema.products.shopId))
      .leftJoin(schema.shopCategories, eq(schema.shopCategories.id, schema.products.shopCategoryId))
      // Out-of-stock products are not shown, so they wait until they are back in stock.
      .where(and(eq(schema.products.active, true), eq(schema.products.inStock, true), isNull(schema.products.aiCategoryId)))
      .orderBy(desc(schema.products.clicks), desc(schema.products.highlightScore), desc(schema.products.id))
      .limit(MAX_PRODUCTS)
  ).map((p) => ({ id: p.id, name: p.name.slice(0, 160), shop: p.shop, path: p.path?.slice(0, 160) ?? null }));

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

  // 0 = "the AI looked and found no fitting category": not asked again, and the product gets none.
  const byAnswer = new Map<number, number[]>();
  for (const p of input.products) {
    const answer = ok(p.categoryId) ?? 0;
    byAnswer.set(answer, [...(byAnswer.get(answer) ?? []), p.id]);
  }
  let answered = 0;
  for (const [answer, ids] of byAnswer) {
    const [res] = (await db.execute(sql`
      UPDATE products SET ai_category_id = ${answer}, category_id = ${answer || null}
      WHERE id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`)) as unknown as [{ changedRows?: number }];
    answered += res.changedRows ?? 0;
  }

  invalidateCategorizer();
  // Answered products already have their category; reviewed shop categories re-sort their products.
  const changed = (touched.length ? await syncProductCategories(undefined, touched) : 0) + answered;
  return { categories: touched.length, products: input.products.length, changed };
}
