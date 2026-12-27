/**
 * Server-side logic behind the worker API: leasing shops, upserting products, finishing runs.
 * Every function here finishes well within Hostinger's 120 s request limit.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { z } from "zod";
import type { candidatesRequest, claimRequest, finishRequest, productsRequest, shopInfoRequest } from "@/shared/api";
import type { ClaimedShop, ScrapedCategory, SyncCursor } from "@/shared/types";
import { domainOf, normalizeText, stripHtml } from "@/shared/normalize";
import { getCategorizer, getCategoryResolver } from "./categories";
import { resolveProductCategory } from "@/shared/categorize";
import { getRates, toAll } from "./currency";
import { refreshHighlights } from "./maintenance";

const LEASE_MINUTES = 60;

type ClaimInput = z.output<typeof claimRequest>;
type ProductsInput = z.output<typeof productsRequest>;
type FinishInput = z.output<typeof finishRequest>;
type CandidatesInput = z.output<typeof candidatesRequest>;

/** Atomically lease up to `limit` due shops for this run and return what the worker needs. */
export async function claimShops(input: ClaimInput): Promise<ClaimedShop[]> {
  const { runId, limit, shopId, browser } = input;
  if (shopId) {
    await db.execute(sql`
      UPDATE shops SET lease_until = NOW() + INTERVAL ${LEASE_MINUTES} MINUTE, lease_run_id = ${runId}
      WHERE id = ${shopId} AND status IN ('active','error','pending') AND (lease_until IS NULL OR lease_until < NOW())`);
  } else {
    // Shops nothing was read from yet go first: the queue of due shops can be two days long.
    await db.execute(sql`
      UPDATE shops SET lease_until = NOW() + INTERVAL ${LEASE_MINUTES} MINUTE, lease_run_id = ${runId}
      WHERE status IN ('active', 'error') AND next_sync_at <= NOW()
        AND (lease_until IS NULL OR lease_until < NOW())
        ${browser ? sql`` : sql`AND needs_browser = 0`}
      ORDER BY (last_synced_at IS NULL AND consecutive_errors = 0 AND JSON_EXTRACT(sync_cursor, '$.seen') IS NULL) DESC, next_sync_at ASC
      LIMIT ${limit}`);
  }
  const rows = await db
    .select()
    .from(schema.shops)
    .where(and(eq(schema.shops.leaseRunId, runId), sql`${schema.shops.leaseUntil} > NOW()`));

  const claimed: ClaimedShop[] = [];
  for (const s of rows) {
    // A null cursor starts a new pass; the pass id marks every product seen in it.
    let cursor = s.syncCursor ?? null;
    if (!cursor || !s.currentRunId) {
      cursor = { passRunId: runId };
      await db.update(schema.shops).set({ currentRunId: runId, syncCursor: cursor }).where(eq(schema.shops.id, s.id));
    }
    await db.execute(sql`
      INSERT INTO sync_runs (shop_id, run_id, github_run_url, status) VALUES (${s.id}, ${runId}, ${input.githubRunUrl ?? null}, 'running')
      ON DUPLICATE KEY UPDATE status = 'running', started_at = NOW(), finished_at = NULL, error = NULL`);
    claimed.push({
      id: s.id,
      name: s.name,
      url: s.url,
      platform: s.platform,
      needsBrowser: s.needsBrowser,
      detected: s.detectedAt != null,
      currency: s.currency,
      adapterConfig: s.adapterConfig ?? null,
      cursor,
    });
  }
  return claimed;
}

async function assertLease(shopId: number, runId: string) {
  const [shop] = await db.select().from(schema.shops).where(eq(schema.shops.id, shopId));
  if (!shop) throw new IngestError(404, "Shop not found");
  if (shop.leaseRunId !== runId) throw new IngestError(409, "Lease lost: another run owns this shop");
  return shop;
}

export class IngestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Upsert shop categories referenced by products; returns externalId → {id, mapped category}. */
async function upsertShopCategories(shopId: number, cats: ScrapedCategory[]) {
  const unique = new Map<string, ScrapedCategory>();
  for (const c of cats) unique.set(c.externalId, c);
  const result = new Map<string, { id: number; categoryId: number | null; trusted: boolean; mixed: boolean }>();
  if (!unique.size) return result;

  const categorizer = await getCategorizer();
  const values = [...unique.values()].map((c) => {
    const m = categorizer.matchPath(c.path ?? c.name);
    return {
      shopId,
      externalId: c.externalId,
      name: c.name.slice(0, 255),
      path: (c.path ?? c.name).slice(0, 1000),
      url: c.url?.slice(0, 1000) ?? null,
      mappedCategoryId: m?.categoryId ?? null,
      mappingSource: m ? ("auto" as const) : null,
    };
  });
  await db
    .insert(schema.shopCategories)
    .values(values)
    .onDuplicateKeyUpdate({
      set: {
        name: sql`VALUES(name)`,
        path: sql`VALUES(path)`,
        url: sql`VALUES(url)`,
        // Keep admin and AI mappings; refresh automatic ones. (mapping_source is read before it is set.)
        mappedCategoryId: sql`IF(mapping_source IN ('admin', 'ai'), mapped_category_id, VALUES(mapped_category_id))`,
        mappingSource: sql`IF(mapping_source IN ('admin', 'ai'), mapping_source, VALUES(mapping_source))`,
      },
    });
  const rows = await db
    .select({
      id: schema.shopCategories.id,
      externalId: schema.shopCategories.externalId,
      mapped: schema.shopCategories.mappedCategoryId,
      source: schema.shopCategories.mappingSource,
      mixed: schema.shopCategories.mixed,
    })
    .from(schema.shopCategories)
    .where(and(eq(schema.shopCategories.shopId, shopId), inArray(schema.shopCategories.externalId, [...unique.keys()])));
  for (const r of rows) result.set(r.externalId, { id: r.id, categoryId: r.mapped, trusted: r.source === "admin" || r.source === "ai", mixed: r.mixed });
  return result;
}

export async function ingestProducts(input: ProductsInput) {
  const shop = await assertLease(input.shopId, input.runId);
  const passRunId = shop.currentRunId ?? input.runId;
  const rates = await getRates();
  const { categorizer, noVetoTops } = await getCategoryResolver();

  // Deduplicate by externalId within the batch.
  const byId = new Map(input.products.map((p) => [p.externalId, p]));
  const products = [...byId.values()];
  const catMap = await upsertShopCategories(
    shop.id,
    products.flatMap((p) => (p.category ? [p.category] : [])),
  );

  if (products.length) {
    const rows = products.map((p) => {
      const cat = p.category ? catMap.get(p.category.externalId) : undefined;
      // In a "mixed" shop category each product goes by its own name (an AI answer is kept below).
      const { categoryId } = resolveProductCategory(
        categorizer,
        { mapped: cat?.categoryId ?? null, mixed: cat?.mixed, name: p.name },
        noVetoTops,
      );
      const currency = (p.currency ?? shop.currency).toUpperCase();
      // Shops use 0 for "ask us"; without a price the site shows "See price" with a link to the shop.
      const price = p.price || null;
      const salePrice = p.salePrice || null;
      const effective = salePrice ?? price;
      const searchText = normalizeText([p.name, p.brand, p.category?.name].filter(Boolean).join(" "));
      return {
        shopId: shop.id,
        externalId: p.externalId,
        name: p.name.slice(0, 500),
        nameNormalized: searchText.slice(0, 600),
        brand: p.brand?.slice(0, 150) ?? null,
        descriptionShort: p.description ? stripHtml(p.description, 480) : null,
        url: p.url,
        imageUrl: p.imageUrl ?? null,
        price,
        salePrice,
        currency,
        priceAll: toAll(effective, currency, rates),
        inStock: p.inStock ?? true,
        shopCategoryId: cat?.id ?? null,
        categoryId,
        lastRunId: passRunId,
        active: true,
      };
    });
    // A renamed product is asked again: an AI answer about a wrongly scraped name (a menu label) is no use.
    const stored = await db
      .select({ id: schema.products.id, externalId: schema.products.externalId, name: schema.products.name })
      .from(schema.products)
      .where(and(eq(schema.products.shopId, shop.id), inArray(schema.products.externalId, rows.map((r) => r.externalId))));
    const newName = new Map(rows.map((r) => [r.externalId, r.name]));
    const renamed = stored.filter((s) => newName.get(s.externalId) !== s.name).map((s) => s.id);
    if (renamed.length) await db.update(schema.products).set({ aiCategoryId: null }).where(inArray(schema.products.id, renamed));
    await db
      .insert(schema.products)
      .values(rows)
      .onDuplicateKeyUpdate({
        set: {
          name: sql`VALUES(name)`,
          nameNormalized: sql`VALUES(name_normalized)`,
          brand: sql`VALUES(brand)`,
          descriptionShort: sql`VALUES(description_short)`,
          url: sql`VALUES(url)`,
          imageUrl: sql`VALUES(image_url)`,
          price: sql`VALUES(price)`,
          salePrice: sql`VALUES(sale_price)`,
          currency: sql`VALUES(currency)`,
          priceAll: sql`VALUES(price_all)`,
          inStock: sql`VALUES(in_stock)`,
          shopCategoryId: sql`VALUES(shop_category_id)`,
          // An AI answer wins; 0 = the AI found no fitting category (e.g. a menu label scraped as a product).
          categoryId: sql`IF(ai_category_id IS NULL, VALUES(category_id), NULLIF(ai_category_id, 0))`,
          lastRunId: sql`VALUES(last_run_id)`,
          lastSeenAt: sql`NOW()`,
          active: sql`1`,
        },
      });
  }

  await db
    .update(schema.shops)
    .set({ syncCursor: (input.cursor as SyncCursor | null) ?? { passRunId }, leaseUntil: sql`NOW() + INTERVAL ${LEASE_MINUTES} MINUTE` })
    .where(eq(schema.shops.id, shop.id));
  await db.execute(sql`
    UPDATE sync_runs SET pages = pages + ${input.pages}, upserted = upserted + ${products.length}
    WHERE run_id = ${input.runId} AND shop_id = ${shop.id}`);
  return { upserted: products.length };
}

/** Store auto-detected platform info. Admin-set name stays; the logo is only filled in when missing. */
export async function updateShopInfo(input: z.output<typeof shopInfoRequest>) {
  const shop = await assertLease(input.shopId, input.runId);
  await db
    .update(schema.shops)
    .set({
      platform: input.platform,
      needsBrowser: input.needsBrowser,
      detectedAt: sql`NOW()`,
      logoUrl: shop.logoUrl ?? input.logoUrl ?? null,
      ...(input.currency ? { currency: input.currency } : {}),
      ...(input.languageScore != null ? { languageScore: input.languageScore } : {}),
    })
    .where(eq(schema.shops.id, shop.id));
  return { ok: true };
}

export async function finishRun(input: FinishInput) {
  const shop = await assertLease(input.shopId, input.runId);
  let deactivated = 0;
  const browserFlag = input.needsBrowser != null ? { needsBrowser: input.needsBrowser } : {};

  if (input.status === "error") {
    const errors = shop.consecutiveErrors + 1;
    // Shops that keep failing are marked "error" but still tried once a week: sites get repaired.
    const backoffHours = errors >= 5 ? 168 : Math.min(2 ** (errors - 1), 48);
    // After a second failure start over: the shop may have moved to another platform.
    const startOver = errors >= 2 && !shop.adapterConfig ? { detectedAt: null, syncCursor: null, currentRunId: null } : {};
    await db
      .update(schema.shops)
      .set({
        lastError: input.error?.slice(0, 4000) ?? "Unknown error",
        consecutiveErrors: errors,
        status: errors >= 5 ? "error" : shop.status,
        nextSyncAt: sql`NOW() + INTERVAL ${backoffHours} HOUR`,
        leaseUntil: null,
        leaseRunId: null,
        ...browserFlag,
        ...startOver,
      })
      .where(eq(schema.shops.id, shop.id));
  } else if (input.complete) {
    // Full pass finished: products not seen in this pass are gone from the shop.
    const passRunId = shop.currentRunId ?? input.runId;
    const [res] = await db.execute(sql`
      UPDATE products SET active = 0
      WHERE shop_id = ${shop.id} AND active = 1 AND (last_run_id IS NULL OR last_run_id <> ${passRunId})`);
    deactivated = (res as unknown as { affectedRows?: number }).affectedRows ?? 0;
    const [{ count }] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.products)
      .where(and(eq(schema.products.shopId, shop.id), eq(schema.products.active, true), eq(schema.products.inStock, true)));
    await db
      .update(schema.shops)
      .set({
        productCount: Number(count),
        lastSyncedAt: sql`NOW()`,
        nextSyncAt: sql`NOW() + INTERVAL ${shop.syncIntervalHours} HOUR`,
        syncCursor: null,
        currentRunId: null,
        lastError: null,
        consecutiveErrors: 0,
        status: shop.status === "error" || shop.status === "pending" ? "active" : shop.status,
        leaseUntil: null,
        leaseRunId: null,
        ...browserFlag,
      })
      .where(eq(schema.shops.id, shop.id));
    // Score this shop's products for the home page now instead of waiting for the daily job.
    await refreshHighlights(shop.id);
  } else if (input.error) {
    // Handed to a worker with a browser (now), or interrupted by the shop, e.g. rate limited (continue
    // later from the saved cursor). Neither counts as an error, and neither clears earlier ones.
    const handOver = input.needsBrowser === true && !shop.needsBrowser;
    await db
      .update(schema.shops)
      .set({ nextSyncAt: handOver ? sql`NOW()` : sql`NOW() + INTERVAL 2 HOUR`, leaseUntil: null, leaseRunId: null, lastError: input.error.slice(0, 4000), ...browserFlag })
      .where(eq(schema.shops.id, shop.id));
  } else {
    // Budget used up mid-pass: keep the cursor and come back soon.
    await db
      .update(schema.shops)
      .set({
        nextSyncAt: sql`NOW()`,
        leaseUntil: null,
        leaseRunId: null,
        lastError: null,
        consecutiveErrors: 0,
        status: shop.status === "error" ? "active" : shop.status,
        ...browserFlag,
      })
      .where(eq(schema.shops.id, shop.id));
  }

  await db.execute(sql`
    UPDATE sync_runs SET status = ${input.status}, finished_at = NOW(), deactivated = ${deactivated}, error = ${input.error ?? null}
    WHERE run_id = ${input.runId} AND shop_id = ${shop.id}`);
  return { deactivated };
}

export async function upsertCandidates(input: CandidatesInput) {
  if (!input.candidates.length) return { inserted: 0 };
  // Suggestions from the public form are done once discovery has verified them.
  const suggested = input.candidates.filter((c) => c.foundVia === "suggestion").map((c) => c.url);
  if (suggested.length) {
    await db.update(schema.shopSuggestions).set({ processed: true }).where(inArray(schema.shopSuggestions.url, suggested));
  }
  const known = new Set(
    (await db.select({ domain: schema.shops.domain }).from(schema.shops)).map((r) => r.domain),
  );
  const values = input.candidates
    .map((c) => ({ ...c, domain: domainOf(c.url) }))
    .filter((c) => !known.has(c.domain))
    .map((c) => ({
      domain: c.domain,
      url: c.url,
      name: c.name ?? null,
      foundVia: c.foundVia,
      detectedPlatform: c.detectedPlatform ?? null,
      country: c.country ?? null,
      languageScore: c.languageScore ?? null,
      signals: c.signals ?? null,
      score: c.score,
      status: c.status ?? "pending",
      notes: c.notes ?? null,
      // For auto-rejected sites this is "last checked"; discovery re-checks them after 30 days.
      reviewedAt: c.status === "rejected" ? sql`NOW()` : null,
    }));
  if (!values.length) return { inserted: 0 };
  await db
    .insert(schema.shopCandidates)
    .values(values)
    .onDuplicateKeyUpdate({
      // Re-verified candidates refresh their score but keep the review status.
      // An auto-rejected site that now passes goes back to pending (status is assigned before notes on purpose:
      // MySQL evaluates the assignments left to right).
      set: {
        score: sql`VALUES(score)`,
        signals: sql`VALUES(signals)`,
        languageScore: sql`VALUES(language_score)`,
        detectedPlatform: sql`VALUES(detected_platform)`,
        status: sql`IF(notes LIKE 'auto:%', VALUES(status), status)`,
        notes: sql`IF(notes LIKE 'auto:%', VALUES(notes), notes)`,
        reviewedAt: sql`IF(notes LIKE 'auto:%', NOW(), reviewed_at)`,
      },
    });
  return { inserted: values.length };
}

export async function knownDomains(): Promise<string[]> {
  const a = await db.select({ d: schema.shops.domain }).from(schema.shops);
  // Auto-rejected sites drop out of the known list 30 days after their last check, so they get another look.
  const b = await db
    .select({ d: schema.shopCandidates.domain })
    .from(schema.shopCandidates)
    .where(
      sql`NOT (COALESCE(${schema.shopCandidates.notes}, '') LIKE 'auto:%' AND COALESCE(${schema.shopCandidates.reviewedAt}, NOW()) < NOW() - INTERVAL 30 DAY)`,
    );
  const optOut = await db.select().from(schema.settings).where(eq(schema.settings.key, "optOutDomains"));
  const extra = (optOut[0]?.value as string[] | undefined) ?? [];
  return [...new Set([...a.map((r) => r.d), ...b.map((r) => r.d), ...extra])];
}
