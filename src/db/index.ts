import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { __albPool?: mysql.Pool };

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: 5,
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: false,
    decimalNumbers: true,
  });
  // The host closes idle connections quickly, and allows an account only so many new ones an hour. Keep them.
  pool.pool.on("connection", (c) => {
    c.query("SET SESSION wait_timeout = 3600", () => {});
  });
  return pool;
}

export const pool = globalForDb.__albPool ?? createPool();
// In production too: pages and API routes are bundled apart and would each open their own connections.
globalForDb.__albPool = pool;

export const db = drizzle(pool, { schema, mode: "default" });
export { schema };
