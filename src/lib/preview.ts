/**
 * Admin "Test preview": run a shop's adapter once, in-process, with a hard time limit
 * so the request stays well under Hostinger's 120 s cap.
 */
import { adapterFor } from "@/scraper/adapters";
import { customAdapter, parseListing } from "@/scraper/adapters/custom";
import { describeError, NeedsBrowserError } from "@/scraper/errors";
import { HttpClient, httpHtmlFetcher } from "@/scraper/http";
import type { AdapterConfig, ClaimedShop, Platform, ScrapedProduct } from "@/shared/types";

export interface PreviewResult {
  ok: boolean;
  adapter: string;
  products: ScrapedProduct[];
  morePages: boolean;
  error?: string;
  ms: number;
}

export async function previewShop(
  shop: { url: string; platform: Platform; currency: string; adapterConfig: AdapterConfig | null },
  limitMs = 60_000,
): Promise<PreviewResult> {
  const started = Date.now();
  const claimed: ClaimedShop = { id: -Date.now(), name: "preview", detected: true, cursor: null, needsBrowser: false, ...shop };
  const adapter = adapterFor(claimed);
  const http = new HttpClient({ delayMs: 400, timeoutMs: 20_000, retries: 0 });
  const run = adapter.fetchPage({ http, plainHtml: httpHtmlFetcher(http), shop: claimed, log: () => {} }, {});
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`Preview timed out after ${limitMs / 1000}s`)), limitMs));
  try {
    const r = await Promise.race([run, timeout]);
    return { ok: r.products.length > 0, adapter: adapter.name, products: r.products.slice(0, 12), morePages: r.nextCursor != null, ms: Date.now() - started, error: r.products.length ? undefined : "No products found on the first page" };
  } catch (err) {
    const error =
      err instanceof NeedsBrowserError
        ? "Nothing readable without a browser. That is fine: the next sync tries one by itself."
        : describeError(err);
    return { ok: false, adapter: adapter.name, products: [], morePages: false, error, ms: Date.now() - started };
  }
}

/** Preview custom selectors against one listing URL (fast feedback while building selectors). */
export async function previewSelectors(listingUrl: string, config: AdapterConfig, currency: string): Promise<PreviewResult> {
  const started = Date.now();
  if (!config.selectors) return { ok: false, adapter: customAdapter.name, products: [], morePages: false, error: "No selectors", ms: 0 };
  try {
    const http = new HttpClient({ delayMs: 0, timeoutMs: 20_000, retries: 0 });
    const res = await http.get(listingUrl);
    const r = parseListing(res.text, res.url, config.selectors, config.currency ?? currency);
    return { ok: r.products.length > 0, adapter: "custom", products: r.products.slice(0, 12), morePages: !!r.nextUrl, ms: Date.now() - started, error: r.products.length ? undefined : "Selectors matched no products" };
  } catch (err) {
    return { ok: false, adapter: "custom", products: [], morePages: false, error: (err as Error).message, ms: Date.now() - started };
  }
}
