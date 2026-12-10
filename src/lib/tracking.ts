import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ADMIN_COOKIE, STATS_COOKIE } from "./auth";
import { normalizeQuery } from "@/shared/normalize";
import { CLICK_SOURCES, PAGE_KINDS, type ClickSource, type PageKind } from "@/db/schema";

const BOT_UA = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;

/** People only: no bots, and not the admin or stats viewers looking at their own site. */
export function shouldCount(req: Request): boolean {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT_UA.test(ua)) return false;
  const cookie = req.headers.get("cookie") ?? "";
  return !cookie.includes(`${ADMIN_COOKIE}=`) && !cookie.includes(`${STATS_COOKIE}=`);
}

/** Today's date in the server's time zone (YYYY-MM-DD), matching CURRENT_DATE in MySQL. */
const today = () => sql`CURRENT_DATE`;

/** Anonymous id that changes every day: nothing stored can be traced back to an IP. */
export function visitorHash(req: Request, day = new Date().toISOString().slice(0, 10)): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const ua = req.headers.get("user-agent") ?? "";
  return createHash("sha256").update(`${day}|${ip}|${ua}|${process.env.SESSION_SECRET ?? ""}`).digest("hex");
}

export const asPageKind = (v: unknown): PageKind => (PAGE_KINDS.includes(v as PageKind) ? (v as PageKind) : "other");
export const asClickSource = (v: unknown): ClickSource => (CLICK_SOURCES.includes(v as ClickSource) ? (v as ClickSource) : "other");

export async function recordPageView(req: Request, kind: PageKind, key: string, search?: { q: string; results: number }) {
  await db.execute(sql`INSERT IGNORE INTO daily_visitors (day, visitor_hash) VALUES (${today()}, ${visitorHash(req)})`);
  await db.execute(sql`
    INSERT INTO page_views (day, kind, \`key\`, views) VALUES (${today()}, ${kind}, ${key.slice(0, 120)}, 1)
    ON DUPLICATE KEY UPDATE views = views + 1`);
  const q = normalizeQuery(search?.q);
  if (kind === "search" && q) {
    const zero = search!.results === 0 ? 1 : 0;
    await db.execute(sql`
      INSERT INTO search_queries (day, query, searches, zero_results) VALUES (${today()}, ${q}, 1, ${zero})
      ON DUPLICATE KEY UPDATE searches = searches + 1, zero_results = zero_results + ${zero}`);
  }
}

export async function recordClickSource(shopId: number, categoryId: number | null, source: ClickSource, rawQuery?: string | null) {
  const q = source === "search" ? normalizeQuery(rawQuery) : "";
  await db.execute(sql`
    INSERT INTO click_sources (day, shop_id, category_id, source, query, count) VALUES (${today()}, ${shopId}, ${categoryId ?? 0}, ${source}, ${q}, 1)
    ON DUPLICATE KEY UPDATE count = count + 1`);
  if (q) {
    await db.execute(sql`
      INSERT INTO search_queries (day, query, clicks) VALUES (${today()}, ${q}, 1)
      ON DUPLICATE KEY UPDATE clicks = clicks + 1`);
  }
}
