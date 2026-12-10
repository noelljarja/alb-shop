import type { ClaimedShop, ScrapedProduct, SyncCursor } from "@/shared/types";
import type { HtmlFetcher, HttpClient } from "../http";

export interface AdapterContext {
  http: HttpClient;
  /** Fetches HTML: plain HTTP, or a headless browser for shops that need JavaScript */
  fetchHtml: HtmlFetcher;
  shop: ClaimedShop;
  log: (msg: string) => void;
}

export interface PageResult {
  products: ScrapedProduct[];
  /** Where to continue; null means the pass over the whole catalogue is complete */
  nextCursor: SyncCursor | null;
  /** Number of HTTP pages this step consumed (for stats and per-run caps) */
  pagesFetched: number;
}

export interface Adapter {
  name: string;
  /** Fetch the next chunk of products starting at `cursor` (empty object = start). */
  fetchPage(ctx: AdapterContext, cursor: SyncCursor): Promise<PageResult>;
}

export function baseUrl(shop: ClaimedShop): string {
  const u = shop.adapterConfig?.apiBase ?? shop.url;
  return u.replace(/\/+$/, "");
}
