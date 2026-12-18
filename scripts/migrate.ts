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
import path from "node:path";
import { syncCategoryTree } from "../src/shared/category-sync";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
  const db = drizzle(conn);
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  const cats = await syncCategoryTree(async (q, p) => (await conn.execute(q, p as never[]))[0]);
  console.log(`Categories: ${cats.written} of ${cats.total} updated from data/categories.json`);
  await conn.end();
  console.log("Migrations applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
