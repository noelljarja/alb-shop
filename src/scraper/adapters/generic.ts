/**
 * Generic adapter: product pages found through sitemaps or a crawl, read as JSON-LD / OpenGraph / visible
 * price and cart button. Works for PrestaShop, OpenCart, Magento, custom sites and JavaScript sites.
 *
 * How a shop has to be read is found out by trying, cheapest first, until sample pages give products:
 *   1. its sitemaps, 2. a crawl of its links, 3. the same two with a headless browser.
 */
import { NeedsBrowserError } from "../errors";
import { extractProduct } from "../extract";
import { HttpError, type HtmlFetcher } from "../http";
import { collectFromSitemaps, crawlForProductUrls } from "../sitemap";
import type { ScrapedProduct } from "@/shared/types";
import type { Adapter, AdapterContext } from "./types";

/** Product pages fetched per fetchPage() call; the worker calls repeatedly until its budget is used. */
const CHUNK = 20;
const SAMPLES = 12;
const BROWSER_SAMPLES = 5;

interface Plan {
  urls: string[];
  fetchHtml: HtmlFetcher;
}
const plans = new Map<number, Promise<Plan>>();

/** Evenly spread picks from a list. */
export function spread<T>(list: T[], n: number): T[] {
  if (list.length <= n) return [...list];
  return Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
}

type Verdict = "priced" | "unpriced" | "none";

/** What sample pages hold. Throws when every sample was refused, because then nothing is known. */
async function judge(ctx: AdapterContext, fetchHtml: HtmlFetcher, urls: string[], samples: number): Promise<Verdict> {
  const picks = spread(urls, samples);
  let verdict: Verdict = "none";
  let lastErr: unknown;
  let failed = 0;
  for (const url of picks) {
    try {
      const page = await fetchHtml(url);
      const product = extractProduct(page.html, page.url, { fallbackCurrency: ctx.shop.currency });
      if (product?.price) return "priced";
      if (product) verdict = "unpriced";
    } catch (err) {
      const gone = err instanceof HttpError && (err.status === 404 || err.status === 410);
      if (!gone) {
        failed++;
        lastErr = err;
      }
    }
  }
  if (picks.length && failed === picks.length) throw lastErr;
  return verdict;
}

async function makePlan(ctx: AdapterContext): Promise<Plan> {
  const { http, shop, plainHtml, browserHtml } = ctx;
  const origin = new URL(shop.url).origin;
  const productUrlPattern = shop.adapterConfig?.productUrlPattern;
  const { products, listings } = await collectFromSitemaps(http, shop.url, { sitemapUrls: shop.adapterConfig?.sitemapUrls, productUrlPattern });
  const use = (urls: string[], fetchHtml: HtmlFetcher, needsBrowser: boolean, how: string): Plan => {
    ctx.needsBrowser = needsBrowser;
    ctx.log(`${urls.length} pages to read (${how})`);
    return { urls, fetchHtml };
  };
  // Sitemap pages that turn out not to be products are mostly categories, so they are crawled too.
  const starts = [...new Set([...listings, ...products])];

  let urls = products;
  let how = "sitemap";
  let verdict = await judge(ctx, plainHtml, urls, SAMPLES);
  if (verdict === "none") {
    urls = await crawlForProductUrls(plainHtml, origin, { productUrlPattern, seeds: spread(starts, 100) });
    how = "crawl";
    verdict = await judge(ctx, plainHtml, urls, SAMPLES);
  }
  if (verdict === "priced") return use(urls, plainHtml, false, how);
  if (!browserHtml) throw new NeedsBrowserError(verdict === "none" ? "No products readable without a browser" : "No prices readable without a browser");

  if (verdict === "unpriced") {
    if ((await judge(ctx, browserHtml, urls, BROWSER_SAMPLES)) === "priced") return use(urls, browserHtml, true, `${how}, browser`);
    // A shop that shows no prices at all. It stays with the browser workers, or it would be handed over every time.
    return use(urls, plainHtml, true, `${how}, no prices`);
  }
  if (products.length && (await judge(ctx, browserHtml, products, BROWSER_SAMPLES)) !== "none") return use(products, browserHtml, true, "sitemap, browser");
  urls = await crawlForProductUrls(browserHtml, origin, { productUrlPattern, seeds: spread(starts, 20), maxPages: 60 });
  if ((await judge(ctx, browserHtml, urls, BROWSER_SAMPLES)) !== "none") return use(urls, browserHtml, true, "crawl, browser");
  ctx.needsBrowser = false;
  throw new Error("No product pages found, with or without a browser. The site may not be a shop, or may need the custom adapter");
}

export const genericAdapter: Adapter = {
  name: "generic",
  async fetchPage(ctx, cursor) {
    let offset = cursor.offset ?? 0;
    let p = plans.get(ctx.shop.id);
    const firstCall = !p;
    if (!p) {
      p = makePlan(ctx);
      plans.set(ctx.shop.id, p);
      p.catch(() => plans.delete(ctx.shop.id));
    }
    const { urls, fetchHtml } = await p;
    // Resuming, but the list has become shorter than the saved position: read it from the start.
    if (firstCall && offset >= urls.length) offset = 0;
    const slice = urls.slice(offset, offset + CHUNK);
    const products: ScrapedProduct[] = [];
    let failures = 0;
    for (const url of slice) {
      try {
        const page = await fetchHtml(url);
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
