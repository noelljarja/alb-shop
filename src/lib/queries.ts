/** Read queries for the public site. */
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db, schema } from "@/db";
import { normalizeText } from "@/shared/normalize";

const { products, shops, categories } = schema;

export type Country = "AL" | "XK" | "MK" | "ME" | "OT";

export interface ProductCard {
  id: number;
  name: string;
  imageUrl: string | null;
  price: number | null;
  salePrice: number | null;
  currency: string;
  priceAll: number | null;
  inStock: boolean;
  brand: string | null;
  shopId: number;
  shopName: string;
  shopSlug: string;
  shopLogo: string | null;
  shopCountry: string;
}

export const cardColumns = {
  id: products.id,
  name: products.name,
  imageUrl: products.imageUrl,
  price: products.price,
  salePrice: products.salePrice,
  currency: products.currency,
  priceAll: products.priceAll,
  inStock: products.inStock,
  brand: products.brand,
  shopId: shops.id,
  shopName: shops.name,
  shopSlug: shops.slug,
  shopLogo: shops.logoUrl,
  shopCountry: shops.country,
};

// ---------- categories ----------

export interface CategoryWithCount {
  id: number;
  slug: string;
  nameSq: string;
  nameEn: string;
  icon: string | null;
  parentId: number | null;
  count: number;
  /** Clicks to shops in the last 30 days + 0.2 × category page views (subcategories add to the parent). */
  popularity: number;
}

/**
 * Popularity per category over the last 30 days, cached for 10 minutes so the home page
 * stays cheap. Used to order categories and size the home page tiles.
 */
const getCategoryPopularity = unstable_cache(
  async (): Promise<[number, number][]> => {
    const [clicks] = (await db.execute(sql`
      SELECT p.category_id AS id, SUM(c.count) AS n FROM product_clicks c JOIN products p ON p.id = c.product_id
      WHERE c.day >= CURDATE() - INTERVAL 29 DAY AND p.category_id IS NOT NULL GROUP BY p.category_id`)) as unknown as [{ id: number; n: string }[]];
    const [views] = (await db.execute(sql`
      SELECT c.id, SUM(v.views) AS n FROM page_views v JOIN categories c ON c.slug = v.\`key\`
      WHERE v.kind = 'category' AND v.day >= CURDATE() - INTERVAL 29 DAY GROUP BY c.id`)) as unknown as [{ id: number; n: string }[]];
    const score = new Map<number, number>();
    for (const r of clicks) score.set(Number(r.id), (score.get(Number(r.id)) ?? 0) + Number(r.n));
    for (const r of views) score.set(Number(r.id), (score.get(Number(r.id)) ?? 0) + 0.2 * Number(r.n));
    return [...score];
  },
  ["category-popularity-v1"],
  { revalidate: 600 },
);

/** Most popular first; product count breaks ties (and decides the order before there are any clicks). */
export const byPopularity = (a: CategoryWithCount, b: CategoryWithCount) => b.popularity - a.popularity || b.count - a.count;

/** All categories with live product counts (a subcategory's count also adds to its parent). */
export async function getCategoryTree(): Promise<{ top: (CategoryWithCount & { children: CategoryWithCount[] })[]; byId: Map<number, CategoryWithCount> }> {
  const rows = await db.select().from(categories).orderBy(asc(categories.sort));
  const counts = await db
    .select({ categoryId: products.categoryId, n: sql<number>`COUNT(*)` })
    .from(products)
    .innerJoin(shops, eq(shops.id, products.shopId))
    .where(and(eq(products.active, true), eq(products.inStock, true), eq(shops.status, "active")))
    .groupBy(products.categoryId);
  const countMap = new Map(counts.map((c) => [c.categoryId, Number(c.n)]));
  const popularity = new Map(await getCategoryPopularity().catch(() => [] as [number, number][]));
  const byId = new Map<number, CategoryWithCount>();
  for (const r of rows) {
    byId.set(r.id, { id: r.id, slug: r.slug, nameSq: r.nameSq, nameEn: r.nameEn, icon: r.icon, parentId: r.parentId, count: countMap.get(r.id) ?? 0, popularity: popularity.get(r.id) ?? 0 });
  }
  for (const c of byId.values()) {
    const parent = c.parentId ? byId.get(c.parentId) : undefined;
    if (parent) {
      parent.count += c.count;
      parent.popularity += c.popularity;
    }
  }
  // Most popular first, at both levels.
  const top = [...byId.values()]
    .filter((c) => c.parentId == null)
    .map((t) => ({ ...t, children: [...byId.values()].filter((c) => c.parentId === t.id).sort(byPopularity) }))
    .sort(byPopularity);
  return { top, byId };
}

export async function getCategoryBySlug(slug: string) {
  const [cat] = await db.select().from(categories).where(eq(categories.slug, slug));
  if (!cat) return null;
  const children = await db.select().from(categories).where(eq(categories.parentId, cat.id)).orderBy(asc(categories.sort));
  const parent = cat.parentId ? (await db.select().from(categories).where(eq(categories.id, cat.parentId)))[0] ?? null : null;
  return { ...cat, children, parent };
}

// ---------- search ----------

export interface SearchParams {
  q?: string;
  category?: string;
  shop?: string;
  country?: Country;
  minPrice?: number;
  maxPrice?: number;
  onSale?: boolean;
  sort?: "relevance" | "price_asc" | "price_desc" | "newest" | "popular";
  page?: number;
  pageSize?: number;
}

// InnoDB's default stopwords and short tokens cannot be required in boolean mode; match those with LIKE.
const FT_STOPWORDS = new Set(["a", "about", "an", "are", "as", "at", "be", "by", "com", "de", "en", "for", "from", "how", "i", "in", "is", "it", "la", "of", "on", "or", "that", "the", "this", "to", "was", "what", "when", "where", "who", "will", "with", "und", "www"]);

function textConditions(q: string): { where: SQL | null; score: SQL | null } {
  const words = normalizeText(q).split(" ").filter(Boolean).slice(0, 8);
  if (!words.length) return { where: null, score: null };
  const ftWords = words.filter((w) => w.length >= 3 && !FT_STOPWORDS.has(w));
  const likeWords = words.filter((w) => !ftWords.includes(w));
  const parts: SQL[] = [];
  let score: SQL | null = null;
  if (ftWords.length) {
    const boolean = ftWords.map((w) => `+${w.replace(/[^\p{L}\p{N}]/gu, "")}*`).join(" ");
    const match = sql`MATCH(${products.nameNormalized}, ${products.brand}) AGAINST (${boolean} IN BOOLEAN MODE)`;
    parts.push(match);
    score = match;
  }
  for (const w of likeWords) parts.push(sql`${products.nameNormalized} LIKE ${`%${w}%`}`);
  return { where: and(...parts) ?? null, score };
}

async function categoryIdsFor(slug: string): Promise<number[] | null> {
  const cat = await getCategoryBySlug(slug);
  if (!cat) return null;
  return [cat.id, ...cat.children.map((c) => c.id)];
}

export interface SearchResult {
  items: ProductCard[];
  total: number;
  page: number;
  pageSize: number;
  facets: {
    categories: { id: number; count: number }[];
    shops: { id: number; slug: string; name: string; count: number }[];
  };
}

/** The conditions of a search. `base` leaves out the category and shop filters. */
async function searchConditions(p: SearchParams) {
  const base: SQL[] = [eq(products.active, true), eq(products.inStock, true), eq(shops.status, "active")];
  const text = p.q ? textConditions(p.q) : { where: null, score: null };
  if (text.where) base.push(text.where);
  if (p.country) base.push(eq(shops.country, p.country));
  if (p.onSale) base.push(sql`${products.salePrice} IS NOT NULL`);
  if (p.minPrice != null) base.push(sql`${products.priceAll} >= ${p.minPrice}`);
  if (p.maxPrice != null) base.push(sql`${products.priceAll} <= ${p.maxPrice}`);

  const filters = [...base];
  if (p.category) {
    const ids = await categoryIdsFor(p.category);
    if (p.category === "other") filters.push(isNull(products.categoryId));
    else filters.push(ids ? inArray(products.categoryId, ids) : sql`FALSE`);
  }
  const shopFilter = p.shop ? eq(shops.slug, p.shop) : null;
  if (shopFilter) filters.push(shopFilter);

  return { text, base, filters, shopFilter };
}

/** How many products a search finds, without fetching them. */
export async function countProducts(p: SearchParams): Promise<number> {
  const { filters } = await searchConditions(p);
  const [{ total }] = await db.select({ total: sql<number>`COUNT(*)` }).from(products).innerJoin(shops, eq(shops.id, products.shopId)).where(and(...filters));
  return Number(total);
}

/** Names of products a search finds, the best-presented first. */
export async function sampleNames(p: SearchParams, limit: number) {
  const { filters } = await searchConditions(p);
  return db
    .select({ name: products.name, shopId: products.shopId })
    .from(products)
    .innerJoin(shops, eq(shops.id, products.shopId))
    .where(and(...filters))
    .orderBy(desc(products.highlightScore), desc(products.id))
    .limit(limit);
}

export async function searchProducts(p: SearchParams): Promise<SearchResult> {
  const pageSize = Math.min(Math.max(1, p.pageSize ?? 25), 150);
  const page = Math.max(1, Math.min(p.page ?? 1, 200));
  const { text, base, filters, shopFilter } = await searchConditions(p);
  const where = and(...filters);
  const order: SQL[] = [];
  switch (p.sort ?? (p.q ? "relevance" : "newest")) {
    case "price_asc":
      order.push(sql`${products.priceAll} IS NULL`, asc(products.priceAll));
      break;
    case "price_desc":
      order.push(desc(products.priceAll));
      break;
    case "popular":
      order.push(desc(products.clicks), desc(products.highlightScore));
      break;
    case "relevance":
      if (text.score) order.push(desc(text.score));
      order.push(desc(products.inStock), desc(products.highlightScore));
      break;
    default:
      order.push(desc(products.firstSeenAt));
  }
  order.push(desc(products.id));

  const [items, [{ total }], catFacets, shopFacets] = await Promise.all([
    db
      .select(cardColumns)
      .from(products)
      .innerJoin(shops, eq(shops.id, products.shopId))
      .where(where)
      .orderBy(...order)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: sql<number>`COUNT(*)` }).from(products).innerJoin(shops, eq(shops.id, products.shopId)).where(where),
    // Category facet ignores the category filter so users can switch categories.
    db
      .select({ id: products.categoryId, count: sql<number>`COUNT(*)` })
      .from(products)
      .innerJoin(shops, eq(shops.id, products.shopId))
      .where(and(...base, ...(shopFilter ? [shopFilter] : [])))
      .groupBy(products.categoryId),
    // Shop facet ignores the shop filter.
    db
      .select({ id: shops.id, slug: shops.slug, name: shops.name, count: sql<number>`COUNT(*)` })
      .from(products)
      .innerJoin(shops, eq(shops.id, products.shopId))
      .where(and(...filters.filter((f) => f !== shopFilter)))
      .groupBy(shops.id, shops.slug, shops.name)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(30),
  ]);

  return {
    items: items.map(normalizeCard),
    total: Number(total),
    page,
    pageSize,
    facets: {
      categories: catFacets.filter((c) => c.id != null).map((c) => ({ id: c.id!, count: Number(c.count) })),
      shops: shopFacets.map((s) => ({ ...s, count: Number(s.count) })),
    },
  };
}

export function normalizeCard<T extends { price: unknown; salePrice: unknown; priceAll: unknown }>(r: T): T {
  return {
    ...r,
    price: r.price == null ? null : Number(r.price),
    salePrice: r.salePrice == null ? null : Number(r.salePrice),
    priceAll: r.priceAll == null ? null : Number(r.priceAll),
  };
}

// ---------- shops ----------

export interface ShopOverview {
  id: number;
  slug: string;
  name: string;
  url: string;
  logoUrl: string | null;
  country: string;
  productCount: number;
  featured: boolean;
  topCategories: { id: number; count: number }[];
  highlights: ProductCard[];
}

/** Shops with their top categories and highlighted products, for the home page and /shops. */
export async function getShopOverview(opts: { country?: Country; category?: string; limit?: number; highlights?: number } = {}): Promise<ShopOverview[]> {
  const conds: SQL[] = [eq(shops.status, "active"), sql`${shops.productCount} > 0`];
  if (opts.country) conds.push(eq(shops.country, opts.country));
  let catIds: number[] | null = null;
  if (opts.category) {
    catIds = await categoryIdsFor(opts.category);
    if (!catIds) return [];
    conds.push(sql`EXISTS (SELECT 1 FROM products p WHERE p.shop_id = ${shops.id} AND p.active = 1 AND p.in_stock = 1 AND p.category_id IN (${sql.join(catIds.map((i) => sql`${i}`), sql`, `)}))`);
  }
  const shopRows = await db
    .select()
    .from(shops)
    .where(and(...conds))
    .orderBy(desc(shops.featured), desc(shops.productCount))
    .limit(opts.limit ?? 200);
  if (!shopRows.length) return [];
  const ids = shopRows.map((s) => s.id);

  const catCounts = await db
    .select({ shopId: products.shopId, categoryId: products.categoryId, n: sql<number>`COUNT(*)` })
    .from(products)
    .where(and(eq(products.active, true), eq(products.inStock, true), inArray(products.shopId, ids), sql`${products.categoryId} IS NOT NULL`))
    .groupBy(products.shopId, products.categoryId);

  const n = opts.highlights ?? 4;
  const catFilter = catIds ? sql`AND p.category_id IN (${sql.join(catIds.map((i) => sql`${i}`), sql`, `)})` : sql``;
  const [hl] = await db.execute(sql`
    SELECT * FROM (
      SELECT p.id, p.name, p.image_url AS imageUrl, p.price, p.sale_price AS salePrice, p.currency, p.price_all AS priceAll,
             p.in_stock AS inStock, p.brand, p.shop_id AS shopId,
             ROW_NUMBER() OVER (PARTITION BY p.shop_id ORDER BY p.highlight_score DESC, p.in_stock DESC, (p.image_url IS NOT NULL) DESC, p.id DESC) AS rn
      FROM products p
      WHERE p.active = 1 AND p.in_stock = 1 AND p.shop_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ${catFilter}
    ) t WHERE t.rn <= ${n}`);

  const byShop = new Map(shopRows.map((s) => [s.id, s]));
  const highlights = new Map<number, ProductCard[]>();
  for (const r of hl as unknown as (ProductCard & { rn: number })[]) {
    const s = byShop.get(r.shopId)!;
    const card = normalizeCard({ ...r, inStock: Boolean(r.inStock), shopName: s.name, shopSlug: s.slug, shopLogo: s.logoUrl, shopCountry: s.country });
    highlights.set(r.shopId, [...(highlights.get(r.shopId) ?? []), card]);
  }

  return shopRows.map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    url: s.url,
    logoUrl: s.logoUrl,
    country: s.country,
    productCount: s.productCount,
    featured: s.featured,
    topCategories: catCounts
      .filter((c) => c.shopId === s.id)
      .map((c) => ({ id: c.categoryId!, count: Number(c.n) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    highlights: highlights.get(s.id) ?? [],
  }));
}

export async function getShopBySlug(slug: string) {
  const [shop] = await db.select().from(shops).where(and(eq(shops.slug, slug), inArray(shops.status, ["active", "error"])));
  return shop ?? null;
}

export async function getSiteStats() {
  const [[p], [s]] = await Promise.all([
    db.select({ n: sql<number>`COUNT(*)` }).from(products).innerJoin(shops, eq(shops.id, products.shopId)).where(and(eq(products.active, true), eq(products.inStock, true), eq(shops.status, "active"))),
    db.select({ n: sql<number>`COUNT(*)` }).from(shops).where(and(eq(shops.status, "active"), sql`${shops.productCount} > 0`)),
  ]);
  return { products: Number(p.n), shops: Number(s.n) };
}
