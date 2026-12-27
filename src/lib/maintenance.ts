/**
 * Housekeeping shared by the daily maintenance job (worker/maintenance.ts, Hostinger cron)
 * and the end of a full sync pass (highlights for one shop).
 */
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ensurePhotoTables } from "./photo-tables";

type Exec = { affectedRows?: number }[] | { affectedRows?: number };
const affected = (r: unknown) => (Array.isArray(r) ? (r[0] as { affectedRows?: number })?.affectedRows : (r as { affectedRows?: number })?.affectedRows) ?? 0;

/**
 * Score products for the home page and "relevance" sort: a picture, in stock, a price, a discount,
 * recent clicks (last 30 days, log-scaled) and being new all help.
 */
export async function refreshHighlights(shopId?: number): Promise<number> {
  const r = await db.execute(sql`
    UPDATE products p
    LEFT JOIN (
      SELECT product_id, SUM(count) AS c FROM product_clicks
      WHERE day >= CURDATE() - INTERVAL 30 DAY ${shopId ? sql`AND shop_id = ${shopId}` : sql``}
      GROUP BY product_id
    ) k ON k.product_id = p.id
    SET p.highlight_score =
        (p.image_url IS NOT NULL) * 30
      + p.in_stock * 20
      + (p.price IS NOT NULL) * 10
      + (p.sale_price IS NOT NULL AND p.price IS NOT NULL AND p.sale_price < p.price) * 15
      + LEAST(ROUND(LN(1 + COALESCE(k.c, 0)) * 8), 40)
      + (p.first_seen_at > NOW() - INTERVAL 14 DAY) * 5
    WHERE p.active = 1 ${shopId ? sql`AND p.shop_id = ${shopId}` : sql``}`);
  return affected(r as Exec);
}

/** Recount the products each shop shows (active and in stock). */
export async function refreshProductCounts(): Promise<void> {
  await db.execute(sql`
    UPDATE shops s
    LEFT JOIN (SELECT shop_id, COUNT(*) AS n FROM products WHERE active = 1 AND in_stock = 1 GROUP BY shop_id) c ON c.shop_id = s.id
    SET s.product_count = COALESCE(c.n, 0)`);
}

/** Free shops whose worker died without finishing, and close their runs. */
export async function recoverExpiredLeases(): Promise<number> {
  await db.execute(sql`
    UPDATE sync_runs r JOIN shops s ON s.id = r.shop_id AND s.lease_run_id = r.run_id
    SET r.status = 'error', r.finished_at = NOW(), r.error = 'Worker stopped without reporting (lease expired)'
    WHERE r.status = 'running' AND s.lease_until < NOW()`);
  const r = await db.execute(sql`UPDATE shops SET lease_until = NULL, lease_run_id = NULL WHERE lease_until < NOW()`);
  // Runs left "running" by any other path for over a day.
  await db.execute(sql`
    UPDATE sync_runs SET status = 'error', finished_at = NOW(), error = 'Abandoned'
    WHERE status = 'running' AND started_at < NOW() - INTERVAL 1 DAY`);
  return affected(r as Exec);
}

/**
 * Refresh exchange rates (Lek per unit) from a free public source. Rates marked manual in the admin are kept.
 * Returns the currencies updated.
 */
export async function refreshExchangeRates(): Promise<string[]> {
  const res = await fetch("https://open.er-api.com/v6/latest/ALL", { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Exchange rate source answered ${res.status}`);
  const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
  if (data.result !== "success" || !data.rates) throw new Error("Exchange rate source returned no rates");
  const manual = new Set(
    (await db.select().from(schema.exchangeRates)).filter((r) => r.manual).map((r) => r.currency),
  );
  const updated: string[] = [];
  for (const cur of ["EUR", "USD", "MKD", "GBP", "CHF"]) {
    const perAll = data.rates[cur];
    if (!perAll || manual.has(cur)) continue;
    const rate = Math.round((1 / perAll) * 1e6) / 1e6;
    await db
      .insert(schema.exchangeRates)
      .values({ currency: cur, rateToAll: rate, manual: false })
      .onDuplicateKeyUpdate({ set: { rateToAll: rate, updatedAt: sql`NOW()` } });
    updated.push(`${cur}=${rate}`);
  }
  return updated;
}

/** Recompute the Lek price of foreign-currency products after rates change. */
export async function refreshPricesInAll(): Promise<number> {
  const r = await db.execute(sql`
    UPDATE products p JOIN exchange_rates r ON r.currency = p.currency
    SET p.price_all = ROUND(COALESCE(p.sale_price, p.price) * r.rate_to_all, 2)
    WHERE p.currency <> 'ALL' AND p.active = 1`);
  return affected(r as Exec);
}

/** Delete old history: sync runs (60 days), click rows (13 months), products gone for 90 days. */
export async function pruneOldData(): Promise<{ runs: number; clicks: number; products: number }> {
  const runs = affected((await db.execute(sql`DELETE FROM sync_runs WHERE started_at < NOW() - INTERVAL 60 DAY`)) as Exec);
  let clicks = affected((await db.execute(sql`DELETE FROM product_clicks WHERE day < CURDATE() - INTERVAL 13 MONTH`)) as Exec);
  // Statistics: unique-visitor hashes are only needed briefly; aggregates are kept like clicks.
  await db.execute(sql`DELETE FROM daily_visitors WHERE day < CURDATE() - INTERVAL 60 DAY`);
  for (const table of ["page_views", "search_queries", "click_sources"]) {
    clicks += affected((await db.execute(sql`DELETE FROM ${sql.raw(table)} WHERE day < CURDATE() - INTERVAL 13 MONTH`)) as Exec);
  }
  const products = affected(
    (await db.execute(sql`DELETE FROM products WHERE active = 0 AND last_seen_at < NOW() - INTERVAL 90 DAY LIMIT 20000`)) as Exec,
  );
  await ensurePhotoTables();
  await db.execute(sql`DELETE FROM product_images WHERE product_id NOT IN (SELECT id FROM products)`);
  return { runs, clicks, products };
}
