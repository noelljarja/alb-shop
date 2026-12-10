import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { __albPool?: mysql.Pool };

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return mysql.createPool({
    uri: url,
    connectionLimit: 5,
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: false,
    decimalNumbers: true,
  });
}

export const pool = globalForDb.__albPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.__albPool = pool;

export const db = drizzle(pool, { schema, mode: "default" });
export { schema };
