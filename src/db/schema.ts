import {
  mysqlTable,
  int,
  bigint,
  varchar,
  text,
  boolean,
  datetime,
  date,
  decimal,
  json,
  mysqlEnum,
  index,
  uniqueIndex,
  primaryKey,
  char,
  customType,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import type { AdapterConfig, SyncCursor } from "@/shared/types";

export const PLATFORMS = [
  "woocommerce",
  "shopify",
  "prestashop",
  "opencart",
  "magento",
  "generic",
  "custom",
  "browser",
] as const;
export const SHOP_STATUSES = ["active", "paused", "error", "pending"] as const;
export const COUNTRIES = ["AL", "XK", "MK", "ME", "OT"] as const; // OT = other countries ("Të tjerë")

const now = sql`CURRENT_TIMESTAMP`;

export const shops = mysqlTable(
  "shops",
  {
    id: int("id").autoincrement().primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    domain: varchar("domain", { length: 255 }).notNull(),
    logoUrl: varchar("logo_url", { length: 1000 }),
    country: mysqlEnum("country", COUNTRIES).notNull().default("AL"),
    currency: varchar("currency", { length: 3 }).notNull().default("ALL"),
    platform: mysqlEnum("platform", PLATFORMS).notNull().default("generic"),
    needsBrowser: boolean("needs_browser").notNull().default(false),
    adapterConfig: json("adapter_config").$type<AdapterConfig>(),
    status: mysqlEnum("status", SHOP_STATUSES).notNull().default("active"),
    shipsToAl: boolean("ships_to_al").notNull().default(true),
    languageScore: int("language_score"),
    descriptionSq: text("description_sq"),
    descriptionEn: text("description_en"),
    productCount: int("product_count").notNull().default(0),
    /** When the platform was last auto-detected; null = the worker detects it before the first sync */
    detectedAt: datetime("detected_at"),
    lastSyncedAt: datetime("last_synced_at"),
    nextSyncAt: datetime("next_sync_at").notNull().default(now),
    syncIntervalHours: int("sync_interval_hours").notNull().default(24),
    syncCursor: json("sync_cursor").$type<SyncCursor | null>(),
    currentRunId: varchar("current_run_id", { length: 64 }),
    leaseUntil: datetime("lease_until"),
    leaseRunId: varchar("lease_run_id", { length: 64 }),
    lastError: text("last_error"),
    consecutiveErrors: int("consecutive_errors").notNull().default(0),
    source: mysqlEnum("source", ["seed", "discovered", "manual", "suggested"]).notNull().default("manual"),
    featured: boolean("featured").notNull().default(false),
    createdAt: datetime("created_at").notNull().default(now),
    updatedAt: datetime("updated_at").notNull().default(now),
  },
  (t) => [
    uniqueIndex("shops_slug_uq").on(t.slug),
    uniqueIndex("shops_domain_uq").on(t.domain),
    index("shops_due_idx").on(t.status, t.nextSyncAt),
  ],
);

export const categories = mysqlTable(
  "categories",
  {
    id: int("id").autoincrement().primaryKey(),
    parentId: int("parent_id"),
    slug: varchar("slug", { length: 120 }).notNull(),
    nameSq: varchar("name_sq", { length: 150 }).notNull(),
    nameEn: varchar("name_en", { length: 150 }).notNull(),
    icon: varchar("icon", { length: 16 }),
    keywords: json("keywords").$type<string[]>().notNull(),
    sort: int("sort").notNull().default(0),
    productCount: int("product_count").notNull().default(0),
  },
  (t) => [uniqueIndex("categories_slug_uq").on(t.slug), index("categories_parent_idx").on(t.parentId)],
);

export const shopCategories = mysqlTable(
  "shop_categories",
  {
    id: int("id").autoincrement().primaryKey(),
    shopId: int("shop_id").notNull(),
    externalId: varchar("external_id", { length: 191 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    path: varchar("path", { length: 1000 }),
    url: varchar("url", { length: 1000 }),
    mappedCategoryId: int("mapped_category_id"),
    /** auto = keyword rules, ai = AI review (worker/categorize.ts), admin = set by hand. admin > ai > auto. */
    mappingSource: mysqlEnum("mapping_source", ["auto", "ai", "admin"]),
    productCount: int("product_count").notNull().default(0),
    /** Products whose name points to another department (see resolveProductCategory). */
    conflicts: int("conflicts").notNull().default(0),
    /** The AI review found products of several departments here: each product is classified by name. */
    mixed: boolean("mixed").notNull().default(false),
    /** When the AI review looked at it; it is not reviewed again unless an admin resets it. */
    aiCheckedAt: datetime("ai_checked_at"),
  },
  (t) => [
    uniqueIndex("shop_categories_uq").on(t.shopId, t.externalId),
    index("shop_categories_mapped_idx").on(t.mappedCategoryId),
  ],
);

export const products = mysqlTable(
  "products",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    shopId: int("shop_id").notNull(),
    externalId: varchar("external_id", { length: 191 }).notNull(),
    name: varchar("name", { length: 500 }).notNull(),
    nameNormalized: varchar("name_normalized", { length: 600 }).notNull(),
    brand: varchar("brand", { length: 150 }),
    descriptionShort: varchar("description_short", { length: 500 }),
    url: varchar("url", { length: 1000 }).notNull(),
    imageUrl: varchar("image_url", { length: 1000 }),
    price: decimal("price", { precision: 14, scale: 2, mode: "number" }),
    salePrice: decimal("sale_price", { precision: 14, scale: 2, mode: "number" }),
    currency: varchar("currency", { length: 3 }).notNull().default("ALL"),
    priceAll: decimal("price_all", { precision: 14, scale: 2, mode: "number" }),
    inStock: boolean("in_stock").notNull().default(true),
    shopCategoryId: int("shop_category_id"),
    categoryId: int("category_id"),
    /** Per-product AI answer, only for products in a "mixed" shop category; wins over the rules. */
    aiCategoryId: int("ai_category_id"),
    highlightScore: int("highlight_score").notNull().default(0),
    clicks: int("clicks").notNull().default(0),
    firstSeenAt: datetime("first_seen_at").notNull().default(now),
    lastSeenAt: datetime("last_seen_at").notNull().default(now),
    lastRunId: varchar("last_run_id", { length: 64 }),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("products_shop_ext_uq").on(t.shopId, t.externalId),
    index("products_shop_active_idx").on(t.shopId, t.active),
    index("products_cat_active_idx").on(t.categoryId, t.active),
    index("products_price_idx").on(t.active, t.priceAll),
    // FULLTEXT index is created in a custom migration (drizzle-kit has no mysql fulltext helper).
  ],
);

const bytes = customType<{ data: Buffer; config: { length: number } }>({ dataType: (c) => `varbinary(${c?.length ?? 255})` });

/** What the image model read from a product's photo, for the photo search (src/shared/image-search.ts). */
export const productImages = mysqlTable("product_images", {
  productId: bigint("product_id", { mode: "number" }).primaryKey(),
  /** Of the photo's address: a new photo is read again. */
  imageHash: char("image_hash", { length: 16 }).notNull(),
  /** Null: the photo could not be read. */
  vector: bytes("vector", { length: 384 }),
  checkedAt: datetime("checked_at").notNull().default(now),
});

export const syncRuns = mysqlTable(
  "sync_runs",
  {
    id: int("id").autoincrement().primaryKey(),
    shopId: int("shop_id").notNull(),
    runId: varchar("run_id", { length: 64 }).notNull(),
    githubRunUrl: varchar("github_run_url", { length: 500 }),
    startedAt: datetime("started_at").notNull().default(now),
    finishedAt: datetime("finished_at"),
    status: mysqlEnum("status", ["running", "success", "partial", "error"]).notNull().default("running"),
    pages: int("pages").notNull().default(0),
    upserted: int("upserted").notNull().default(0),
    deactivated: int("deactivated").notNull().default(0),
    error: text("error"),
  },
  (t) => [index("sync_runs_shop_idx").on(t.shopId, t.startedAt), uniqueIndex("sync_runs_run_uq").on(t.runId, t.shopId)],
);

export const shopCandidates = mysqlTable(
  "shop_candidates",
  {
    id: int("id").autoincrement().primaryKey(),
    domain: varchar("domain", { length: 255 }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    name: varchar("name", { length: 200 }),
    foundVia: varchar("found_via", { length: 100 }).notNull(),
    detectedPlatform: varchar("detected_platform", { length: 30 }),
    country: varchar("country", { length: 2 }),
    languageScore: int("language_score"),
    signals: json("signals").$type<Record<string, unknown>>(),
    score: int("score").notNull().default(0),
    status: mysqlEnum("status", ["pending", "approved", "rejected"]).notNull().default("pending"),
    notes: text("notes"),
    createdAt: datetime("created_at").notNull().default(now),
    reviewedAt: datetime("reviewed_at"),
  },
  (t) => [uniqueIndex("shop_candidates_domain_uq").on(t.domain), index("shop_candidates_status_idx").on(t.status, t.score)],
);

export const shopSuggestions = mysqlTable("shop_suggestions", {
  id: int("id").autoincrement().primaryKey(),
  url: varchar("url", { length: 500 }).notNull(),
  name: varchar("name", { length: 200 }),
  note: varchar("note", { length: 1000 }),
  createdAt: datetime("created_at").notNull().default(now),
  processed: boolean("processed").notNull().default(false),
});

export const exchangeRates = mysqlTable("exchange_rates", {
  currency: varchar("currency", { length: 3 }).primaryKey(),
  rateToAll: decimal("rate_to_all", { precision: 14, scale: 6, mode: "number" }).notNull(),
  updatedAt: datetime("updated_at").notNull().default(now),
  manual: boolean("manual").notNull().default(false),
});

export const settings = mysqlTable("settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: json("value").notNull(),
});

export const productClicks = mysqlTable(
  "product_clicks",
  {
    productId: bigint("product_id", { mode: "number" }).notNull(),
    shopId: int("shop_id").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    count: int("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.day] }), index("product_clicks_shop_day_idx").on(t.shopId, t.day)],
);

// ---------- statistics ----------

/** People who may open the /stats area. Created by the admin; no self sign-up. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 190 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  passwordHash: varchar("password_hash", { length: 100 }).notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: datetime("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  lastLoginAt: datetime("last_login_at"),
});

/** One row per anonymous visitor per day (daily-rotating hash, no IP or cookie stored). */
export const dailyVisitors = mysqlTable(
  "daily_visitors",
  {
    day: date("day", { mode: "string" }).notNull(),
    visitorHash: varchar("visitor_hash", { length: 64 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.visitorHash] })],
);

export const PAGE_KINDS = ["home", "category", "shop", "search", "other"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export const pageViews = mysqlTable(
  "page_views",
  {
    day: date("day", { mode: "string" }).notNull(),
    kind: mysqlEnum("kind", PAGE_KINDS).notNull(),
    key: varchar("key", { length: 120 }).notNull().default(""),
    views: int("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.kind, t.key] }), index("page_views_kind_key_idx").on(t.kind, t.key, t.day)],
);

export const searchQueries = mysqlTable(
  "search_queries",
  {
    day: date("day", { mode: "string" }).notNull(),
    query: varchar("query", { length: 100 }).notNull(),
    searches: int("searches").notNull().default(0),
    zeroResults: int("zero_results").notNull().default(0),
    clicks: int("clicks").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.query] })],
);

export const CLICK_SOURCES = ["search", "category", "shop", "home", "other"] as const;
export type ClickSource = (typeof CLICK_SOURCES)[number];

/** Outbound clicks by where they came from; links "searched X" to "clicked at shop Y". */
export const clickSources = mysqlTable(
  "click_sources",
  {
    day: date("day", { mode: "string" }).notNull(),
    shopId: int("shop_id").notNull(),
    categoryId: int("category_id").notNull().default(0),
    source: mysqlEnum("source", CLICK_SOURCES).notNull(),
    query: varchar("query", { length: 100 }).notNull().default(""),
    count: int("count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.shopId, t.categoryId, t.source, t.query] }),
    index("click_sources_query_idx").on(t.query, t.day),
  ],
);

// ---------- gift helper ----------

/**
 * One row per request to the gift helper, without anything about who asked. The text is kept only when
 * the helper fell short or the visitor rated the answer as bad, scrubbed of names and numbers, and for
 * 30 days at most (src/lib/gift-learning.ts).
 */
export const giftChats = mysqlTable(
  "gift_chats",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    createdAt: datetime("created_at").notNull().default(now),
    locale: varchar("locale", { length: 2 }).notNull(),
    message: varchar("message", { length: 300 }),
    request: json("request").$type<Record<string, unknown>>().notNull(),
    /** Ids of the ideas shown. */
    ideas: json("ideas").$type<string[]>().notNull(),
    results: int("results").notNull().default(0),
    /** Unknown words or too few results. */
    fellShort: boolean("fell_short").notNull().default(false),
    /** 1 = good, -1 = bad, null = not rated. */
    rating: int("rating"),
    reason: varchar("reason", { length: 20 }),
    /** When the daily learning step looked at it. */
    reviewedAt: datetime("reviewed_at"),
  },
  (t) => [index("gift_chats_review_idx").on(t.reviewedAt, t.createdAt), index("gift_chats_created_idx").on(t.createdAt)],
);

export type Shop = typeof shops.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type ShopCategory = typeof shopCategories.$inferSelect;
export type ShopCandidate = typeof shopCandidates.$inferSelect;
