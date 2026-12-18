/**
 * Brings the category tree in the database in line with data/categories.json: only categories whose
 * entry in the file changed since the last sync are written, so edits made in admin stay until then.
 * Used at start-up (scripts/migrate.ts) and by the daily re-sort (/api/worker/recategorize), because
 * not every host runs the start-up step. Plain SQL, no drizzle schema: migrate.js is bundled on its own.
 */
import { createHash } from "node:crypto";
// Built into each bundle, so the tree is there whatever files the host keeps next to the app.
import categoryTree from "../../data/categories.json";

type CatNode = { slug: string; nameSq: string; nameEn: string; icon?: string; keywords: string[]; children?: CatNode[] };

/** Settings key: what each category's file entry looked like when it was last written to the database. */
const SYNCED_KEY = "categoriesSynced";

/** Runs one statement and returns its rows (mysql2's connection.execute or pool.execute, first element). */
export type Exec = (query: string, params: unknown[]) => Promise<unknown>;

export async function syncCategoryTree(exec: Exec): Promise<{ written: number; total: number }> {
  const conn = { execute: async (q: string, p: unknown[]) => [await exec(q, p)] as unknown };
  const tree = categoryTree as CatNode[];
  const [saved] = (await conn.execute("SELECT value FROM settings WHERE `key` = ?", [SYNCED_KEY])) as unknown as [{ value: unknown }[]];
  const value = saved[0]?.value;
  const before = ((typeof value === "string" ? JSON.parse(value) : value) ?? {}) as Record<string, string>;
  const after: Record<string, string> = {};
  let written = 0;
  const findId = async (slug: string) => {
    const [rows] = (await conn.execute("SELECT id FROM categories WHERE slug = ?", [slug])) as unknown as [{ id: number }[]];
    return rows[0]?.id;
  };
  const upsert = async (c: CatNode, parentId: number | null, sort: number) => {
    const entry = [c.nameSq, c.nameEn, c.icon ?? null, c.keywords, parentId, sort];
    after[c.slug] = createHash("sha1").update(JSON.stringify(entry)).digest("hex");
    const known = await findId(c.slug);
    if (known != null && before[c.slug] === after[c.slug]) return known;
    written++;
    await conn.execute(
      `INSERT INTO categories (slug, name_sq, name_en, icon, keywords, parent_id, sort) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name_sq = VALUES(name_sq), name_en = VALUES(name_en), icon = VALUES(icon),
         keywords = VALUES(keywords), parent_id = VALUES(parent_id), sort = VALUES(sort)`,
      [c.slug, c.nameSq, c.nameEn, c.icon ?? null, JSON.stringify(c.keywords), parentId, sort],
    );
    return (await findId(c.slug))!;
  };
  let sort = 0;
  for (const top of tree) {
    const id = await upsert(top, null, sort++);
    let childSort = 0;
    for (const child of top.children ?? []) await upsert(child, id, childSort++);
  }
  await conn.execute("INSERT INTO settings (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [SYNCED_KEY, JSON.stringify(after)]);
  return { written, total: Object.keys(after).length };
}

