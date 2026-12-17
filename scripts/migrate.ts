/**
 * Applies pending SQL migrations from ./drizzle and brings the category tree and its keywords in line
 * with data/categories.json. Runs on every `npm start` (idempotent), so keyword fixes go live with a
 * deploy; the daily maintenance job then re-sorts the products. Edits made in admin stay until that
 * category's entry in the file changes.
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

type CatNode = { slug: string; nameSq: string; nameEn: string; icon?: string; keywords: string[]; children?: CatNode[] };

/** Settings key: what each category's file entry looked like when it was last written to the database. */
const SYNCED_KEY = "categoriesSynced";

/** Like seed.ts's categories, but only those whose file entry changed since the last start. Written
 *  without drizzle's schema: this file is bundled on its own. */
async function syncCategories(conn: mysql.Connection) {
  const file = path.resolve(process.cwd(), "data", "categories.json");
  if (!existsSync(file)) return;
  const tree = JSON.parse(readFileSync(file, "utf8")) as CatNode[];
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
  console.log(`Categories: ${written} of ${Object.keys(after).length} updated from data/categories.json`);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
  const db = drizzle(conn);
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  await syncCategories(conn);
  await conn.end();
  console.log("Migrations applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
