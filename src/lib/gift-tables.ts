import { sql } from "drizzle-orm";
import { db } from "@/db";

let ready: Promise<unknown> | null = null;

/**
 * Creates the gift helper's table when it is missing. Same as drizzle/0006_gift_chats.sql, which also
 * only creates what is not there: not every host runs the migrations at start-up.
 */
export function ensureGiftTables(): Promise<unknown> {
  ready ??= db
    .execute(sql`
      CREATE TABLE IF NOT EXISTS gift_chats (
        id varchar(36) NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        locale varchar(2) NOT NULL,
        message varchar(300),
        request json NOT NULL,
        ideas json NOT NULL,
        results int NOT NULL DEFAULT 0,
        fell_short boolean NOT NULL DEFAULT false,
        rating int,
        reason varchar(20),
        reviewed_at datetime,
        CONSTRAINT gift_chats_id PRIMARY KEY (id),
        INDEX gift_chats_review_idx (reviewed_at, created_at),
        INDEX gift_chats_created_idx (created_at)
      )`)
    .catch((err) => {
      ready = null; // try again next time
      throw err;
    });
  return ready;
}
