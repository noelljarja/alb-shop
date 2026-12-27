/** Search by photo: what the worker still has to read, and finding the products that look alike. */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ImageVectorsRequest } from "@/shared/api";
import { buildIndex, mostAlike, PHOTO_CATEGORIES, type PhotoIndex } from "@/shared/image-search";
import { ensurePhotoTables } from "./photo-tables";
import { cardColumns, type ProductCard } from "./queries";

const { products, shops, categories } = schema;
const FRESH = 15 * 60 * 1000;
const PAGE = 2000;

const covered = sql`p.category_id IN (SELECT id FROM categories WHERE slug IN (${sql.join(PHOTO_CATEGORIES.map((s) => sql`${s}`), sql`, `)}))`;

export const hasPhotoSearch = (slug: string) => PHOTO_CATEGORIES.includes(slug);

/** Products with a new or changed photo, by id. Photos that could not be read are tried again after a month. */
export async function photosToRead(after: number): Promise<{ id: number; url: string; hash: string }[]> {
  await ensurePhotoTables();
  const [rows] = (await db.execute(sql`
    SELECT p.id, p.image_url AS url, LEFT(SHA1(p.image_url), 16) AS hash
    FROM products p LEFT JOIN product_images i ON i.product_id = p.id
    WHERE p.id > ${after} AND p.active = 1 AND p.in_stock = 1 AND p.image_url IS NOT NULL AND ${covered}
      AND (i.product_id IS NULL OR i.image_hash <> LEFT(SHA1(p.image_url), 16)
        OR (i.\`vector\` IS NULL AND i.checked_at < NOW() - INTERVAL 30 DAY))
    ORDER BY p.id LIMIT 500`)) as unknown as [{ id: number; url: string; hash: string }[]];
  return rows.map((r) => ({ ...r, id: Number(r.id) }));
}

export async function storeVectors({ images }: ImageVectorsRequest) {
  await ensurePhotoTables();
  if (images.length) {
    const rows = images.map((i) => sql`(${i.id}, ${i.hash}, ${i.vector ? Buffer.from(i.vector, "base64") : null}, NOW())`);
    await db.execute(sql`
      INSERT INTO product_images (product_id, image_hash, \`vector\`, checked_at) VALUES ${sql.join(rows, sql`, `)}
      ON DUPLICATE KEY UPDATE image_hash = VALUES(image_hash), \`vector\` = VALUES(\`vector\`), checked_at = VALUES(checked_at)`);
  }
  return { stored: images.length };
}

const memory = globalThis as unknown as { __photoIndex?: { index: PhotoIndex; at: number }; __photoIndexLoad?: Promise<PhotoIndex> };

async function load(): Promise<PhotoIndex> {
  await ensurePhotoTables();
  const rows: { id: number; vector: Buffer }[] = [];
  for (let after = 0; ; ) {
    const [page] = (await db.execute(sql`
      SELECT i.product_id AS id, i.\`vector\` FROM product_images i JOIN products p ON p.id = i.product_id
      WHERE i.product_id > ${after} AND i.\`vector\` IS NOT NULL AND p.active = 1 AND p.in_stock = 1 AND ${covered}
      ORDER BY i.product_id LIMIT ${sql.raw(String(PAGE))}`)) as unknown as [{ id: number; vector: Buffer }[]];
    rows.push(...page.map((r) => ({ id: Number(r.id), vector: r.vector })));
    if (page.length < PAGE) break;
    after = Number(page[page.length - 1].id);
  }
  const index = buildIndex(rows);
  memory.__photoIndex = { index, at: Date.now() };
  return index;
}

/** The product vectors, kept in memory. Old ones are used while new ones are read. */
async function getIndex(): Promise<PhotoIndex> {
  const have = memory.__photoIndex;
  if (have && Date.now() - have.at < FRESH) return have.index;
  const loading = (memory.__photoIndexLoad ??= load().finally(() => (memory.__photoIndexLoad = undefined)));
  if (!have) return loading;
  loading.catch((e) => console.error("Photo index:", e instanceof Error ? e.message : e));
  return have.index;
}

export async function findByPhoto(views: Int8Array[], limit = 40): Promise<ProductCard[]> {
  const alike = mostAlike(await getIndex(), views, limit);
  if (!alike.length) return [];
  const rows = await db
    .select(cardColumns)
    .from(products)
    .innerJoin(shops, eq(shops.id, products.shopId))
    .where(and(inArray(products.id, alike.map((a) => a.id)), eq(products.active, true), eq(products.inStock, true), eq(shops.status, "active")));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return alike.flatMap((a) => byId.get(a.id) ?? []);
}

/** Names of the covered categories, for the page. */
export const photoCategories = () =>
  db.select({ slug: categories.slug, nameSq: categories.nameSq, nameEn: categories.nameEn }).from(categories).where(inArray(categories.slug, PHOTO_CATEGORIES));
