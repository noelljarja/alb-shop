/**
 * Sync worker: claim due shops from the website, scrape them, push products back in batches.
 * Runs in GitHub Actions (sync.yml) or locally: `npm run worker:sync`.
 *
 * Env: WORKER_API_URL, WORKER_TOKEN, SHARD, SHOP_ID (force one shop), TIME_BUDGET_MIN (default 300),
 *      PER_SHOP_MIN (default 45), BROWSER=1 to allow shops that need a headless browser.
 */
import { appendFileSync } from "node:fs";
import { api, githubRunUrl, runId as makeRunId, UnreachableError } from "./lib/api";
import { adapterFor, genericAdapter, shopifyAdapter, woocommerceAdapter, type Adapter } from "../src/scraper/adapters";
import { detectShop } from "../src/scraper/detect";
import { HttpClient, HttpError, httpHtmlFetcher, RobotsDisallowedError } from "../src/scraper/http";
import type { ClaimedShop, ScrapedProduct, SyncCursor } from "../src/shared/types";

const BATCH = 200;
const budgetMs = Number(process.env.TIME_BUDGET_MIN ?? 300) * 60_000;
const perShopMs = Number(process.env.PER_SHOP_MIN ?? 45) * 60_000;
const browserAllowed = process.env.BROWSER === "1";
const forcedShopId = process.env.SHOP_ID ? Number(process.env.SHOP_ID) : undefined;
const startedAt = Date.now();
const runId = makeRunId("sync");
let connected = false;

function log(msg: string) {
  const t = ((Date.now() - startedAt) / 1000).toFixed(0).padStart(5);
  console.log(`[${t}s] ${msg}`);
}

async function syncShop(shop: ClaimedShop) {
  const http = new HttpClient({ delayMs: shop.adapterConfig?.delayMs ?? 1200 });
  if (!shop.detected) {
    try {
      const d = await detectShop(http, shop.url);
      log(`  detected ${shop.name}: ${d.platform}${d.needsBrowser ? " (needs browser)" : ""}, ${d.currency}, Albanian score ${d.languageScore}`);
      await api.shopInfo({ shopId: shop.id, runId, platform: d.platform, needsBrowser: d.needsBrowser, logoUrl: d.logoUrl, currency: d.currency, languageScore: d.languageScore });
      shop = { ...shop, platform: d.platform, needsBrowser: d.needsBrowser, currency: d.currency, detected: true };
      if (shop.needsBrowser && !browserAllowed) {
        await api.finish({ shopId: shop.id, runId, complete: false, status: "partial" });
        log(`⏸ ${shop.name}: needs a browser; left for a browser-enabled worker`);
        return;
      }
    } catch (err) {
      log(`✖ ${shop.name}: detection failed: ${(err as Error).message}`);
      await api.finish({ shopId: shop.id, runId, complete: false, status: "error", error: `Detection failed: ${(err as Error).message}` });
      return;
    }
  }
  let fetchHtml = httpHtmlFetcher(http);
  if (shop.needsBrowser) {
    const { browserHtmlFetcher } = await import("../src/scraper/browser");
    fetchHtml = browserHtmlFetcher(http);
  }
  let adapter: Adapter = adapterFor(shop);
  // Platform APIs (WooCommerce Store API, Shopify products.json) can be disabled; then use sitemap + JSON-LD.
  const apiAdapter = (a: Adapter) => a === woocommerceAdapter || a === shopifyAdapter;
  // A cursor with an offset means an earlier run fell back to the generic adapter.
  if (apiAdapter(adapter) && shop.cursor?.offset != null) adapter = genericAdapter;
  let cursor: SyncCursor = { ...(shop.cursor ?? {}) };
  const deadline = Math.min(Date.now() + perShopMs, startedAt + budgetMs);
  const maxPages = shop.adapterConfig?.maxPagesPerRun ?? Infinity;
  const ctx = { http, fetchHtml, shop, log: (m: string) => log(`  ${m}`) };
  let pages = 0;
  let pushed = 0;
  let buffer: ScrapedProduct[] = [];

  log(`▶ ${shop.name} (#${shop.id}, ${adapter.name}${shop.needsBrowser ? ", browser" : ""}) from ${JSON.stringify(cursor)}`);

  /** Push buffered products; the last request also saves the cursor (even with no products). */
  const flush = async (nextCursor: SyncCursor | null, pageCount: number) => {
    do {
      const chunk = buffer.splice(0, BATCH);
      const last = buffer.length === 0;
      await api.products({ shopId: shop.id, runId, products: chunk, cursor: last ? nextCursor : cursor, pages: last ? pageCount : 0 });
      pushed += chunk.length;
    } while (buffer.length);
  };

  try {
    for (;;) {
      let result;
      try {
        result = await adapter.fetchPage(ctx, cursor);
      } catch (err) {
        const firstPage = (cursor.page ?? 1) === 1 && cursor.offset == null;
        const apiMissing = err instanceof HttpError ? [401, 403, 404].includes(err.status) : /unexpected response|Expected JSON/.test(String(err));
        if (apiAdapter(adapter) && firstPage && apiMissing) {
          log(`  ${adapter.name} API unavailable, falling back to sitemap + JSON-LD`);
          adapter = genericAdapter;
          cursor = { ...cursor, page: undefined, offset: 0 };
          continue;
        }
        throw err;
      }
      pages += result.pagesFetched;
      const seen = (cursor.seen ?? 0) + result.products.length;
      const next = result.nextCursor ? { ...result.nextCursor, seen } : null;
      buffer.push(...result.products);
      if (next) {
        await flush(next, result.pagesFetched);
        cursor = next;
      } else {
        // Pass complete. Refuse to deactivate a whole shop if the pass found nothing.
        await flush({ ...cursor, seen }, result.pagesFetched);
        if (seen === 0) {
          await api.finish({ shopId: shop.id, runId, complete: false, status: "error", error: "Pass finished with 0 products; check the adapter configuration" });
          log(`✖ ${shop.name}: no products found`);
          return;
        }
        const r = await api.finish({ shopId: shop.id, runId, complete: true, status: "success" });
        log(`✔ ${shop.name}: ${seen} products in pass (${pushed} this run, ${r.deactivated} deactivated, ${http.requestCount} requests)`);
        return;
      }
      if (Date.now() > deadline || pages >= maxPages) {
        await api.finish({ shopId: shop.id, runId, complete: false, status: "partial" });
        log(`⏸ ${shop.name}: paused after ${pages} pages, ${pushed} products; will resume from ${JSON.stringify(cursor)}`);
        return;
      }
    }
  } catch (err) {
    const msg = err instanceof RobotsDisallowedError ? `robots.txt disallows ${err.url}` : (err as Error).message ?? String(err);
    log(`✖ ${shop.name}: ${msg}`);
    try {
      if (buffer.length) buffer = [];
      await api.finish({ shopId: shop.id, runId, complete: false, status: "error", error: msg.slice(0, 4000) });
    } catch (e) {
      log(`  could not report error: ${(e as Error).message}`);
    }
  }
}

async function main() {
  log(`Sync worker ${runId} (budget ${budgetMs / 60_000} min, browser ${browserAllowed ? "on" : "off"})`);
  let count = 0;
  while (Date.now() - startedAt < budgetMs - 60_000) {
    const { shops } = await api.claim({ runId, limit: 1, shopId: forcedShopId, githubRunUrl: githubRunUrl(), browser: browserAllowed });
    if (!connected) {
      connected = true;
      // sync.yml fails the run when no shard sets this.
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `connected_${process.env.SHARD ?? "0"}=1\n`);
    }
    if (!shops.length) break;
    for (const shop of shops) {
      await syncShop(shop);
      count++;
    }
    if (forcedShopId) break;
  }
  if (browserAllowed) {
    const { closeBrowser } = await import("../src/scraper/browser");
    await closeBrowser();
  }
  log(`Done: ${count} shop(s) processed`);
}

main().catch((err) => {
  // Some GitHub runners cannot reach the website while others can. Nothing was claimed yet, so the other
  // shards take the shops; sync.yml's "check" job fails the run if no shard got through.
  if (err instanceof UnreachableError && !connected && process.env.GITHUB_ACTIONS) {
    console.log(`::warning title=Shard ${process.env.SHARD} skipped::${err.message}. Due shops are left for the other shards or the next run.`);
    process.exit(0);
  }
  console.error(err);
  process.exit(1);
});
