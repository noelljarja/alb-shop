/**
 * Generic adapter: sitemap → product pages → JSON-LD / OpenGraph.
 * Works for PrestaShop, OpenCart, Magento, custom sites, and (with a browser fetcher) JS sites.
 */
import { extractProduct } from "../extract";
import { HttpError } from "../http";
import { collectProductUrls } from "../sitemap";
import type { ScrapedProduct } from "@/shared/types";
import type { Adapter } from "./types";

/** Product pages fetched per fetchPage() call; the worker calls repeatedly until its budget is used. */
const CHUNK = 20;
const urlCache = new Map<number, Promise<string[]>>();

export const genericAdapter: Adapter = {
  name: "generic",
  async fetchPage(ctx, cursor) {
    let p = urlCache.get(ctx.shop.id);
    if (!p) {
      p = collectProductUrls(ctx.http, ctx.shop.url, {
        sitemapUrls: ctx.shop.adapterConfig?.sitemapUrls,
        productUrlPattern: ctx.shop.adapterConfig?.productUrlPattern,
      });
      urlCache.set(ctx.shop.id, p);
    }
    const urls = await p;
    if (!urls.length) throw new Error("No sitemap or product URLs found; configure sitemap URLs or use the custom adapter");
    const offset = cursor.offset ?? 0;
    const slice = urls.slice(offset, offset + CHUNK);
    const products: ScrapedProduct[] = [];
    let failures = 0;
    for (const url of slice) {
      // Pages robots.txt forbids are skipped quietly (marketplaces often disallow seller pages).
      if (!(await ctx.http.isAllowed(url))) continue;
      try {
        const page = await ctx.fetchHtml(url);
        const product = extractProduct(page.html, page.url, { fallbackCurrency: ctx.shop.adapterConfig?.currency ?? ctx.shop.currency });
        if (product) products.push(product);
      } catch (err) {
        // Stale sitemaps list removed pages; only connection/server trouble counts toward giving up.
        const gone = err instanceof HttpError && (err.status === 404 || err.status === 410);
        if (!gone) failures++;
        if (failures > CHUNK / 2) throw err;
        if (!gone) ctx.log(`  skip ${url}: ${(err as Error).message}`);
      }
    }
    const next = offset + slice.length;
    return {
      products,
      nextCursor: next >= urls.length ? null : { ...cursor, offset: next },
      pagesFetched: slice.length,
    };
  },
};
