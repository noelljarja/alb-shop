import { sql } from "drizzle-orm";
import { db } from "@/db";

let ready: Promise<unknown> | null = null;

/**
 * Creates the photo search's table when it is missing, like drizzle/0007_photo_search.sql (see gift-tables.ts).
 * `vector` is quoted: a reserved word in MariaDB, which the live site uses.
 */
export function ensurePhotoTables(): Promise<unknown> {
  ready ??= db
    .execute(sql`
      CREATE TABLE IF NOT EXISTS product_images (
        product_id bigint NOT NULL,
        image_hash char(16) NOT NULL,
        \`vector\` varbinary(384),
        checked_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT product_images_product_id PRIMARY KEY (product_id)
      )`)
    .catch((err) => {
      ready = null; // try again next time
      throw err;
    });
  return ready;
}
