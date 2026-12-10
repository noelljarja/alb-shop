/** Applies pending SQL migrations from ./drizzle. Runs on every `npm start` (idempotent). */
import "dotenv/config";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import path from "node:path";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
  const db = drizzle(conn);
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  await conn.end();
  console.log("Migrations applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
