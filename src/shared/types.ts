/** Shared types used by the web app, the scraper and the GitHub Actions worker. */

export type Platform =
  | "woocommerce"
  | "shopify"
  | "prestashop"
  | "opencart"
  | "magento"
  | "generic"
  | "custom"
  | "browser";

/** Per-shop adapter settings, editable by the admin. Every field is optional. */
export interface AdapterConfig {
  /** Override the WooCommerce Store API / Shopify base, e.g. "https://shop.al/shop" */
  apiBase?: string;
  /** Sitemap URL(s) for the generic adapter; default is robots.txt + /sitemap.xml */
  sitemapUrls?: string[];
  /** Regex a URL must match to be treated as a product page (generic adapter) */
  productUrlPattern?: string;
  /** Listing pages for the custom adapter (category pages, "all products" page) */
  listingUrls?: string[];
  /** CSS selectors for the custom adapter */
  selectors?: CustomSelectors;
  /** Max pages (API pages or product pages) fetched per run before saving the cursor */
  maxPagesPerRun?: number;
  /** Delay between requests to this host in ms (default 1200) */
  delayMs?: number;
  /** Force a currency when the site does not state it */
  currency?: string;
}

export interface CustomSelectors {
  item: string;
  name: string;
  link: string;
  price?: string;
  salePrice?: string;
  image?: string;
  nextPage?: string;
  /** Text on the item that marks it as out of stock */
  outOfStock?: string;
}

/** Where a shop's sync stopped; saved after every page so the next run can continue. */
export interface SyncCursor {
  /** API page number (woocommerce/shopify) or listing page (custom) */
  page?: number;
  /** Offset into the product URL list (generic) */
  offset?: number;
  /** Index into listingUrls (custom) */
  listingIndex?: number;
  /** Next page URL (custom) */
  nextUrl?: string | null;
  /** Products seen so far in this pass (guards against wiping a shop when a pass finds nothing) */
  seen?: number;
  /** Run that started this pass; products not touched by it are deactivated at the end */
  passRunId?: string;
}

export interface ScrapedCategory {
  externalId: string;
  name: string;
  path?: string;
  url?: string;
}

export interface ScrapedProduct {
  externalId: string;
  name: string;
  url: string;
  imageUrl?: string | null;
  price?: number | null;
  salePrice?: number | null;
  currency?: string | null;
  inStock?: boolean;
  brand?: string | null;
  description?: string | null;
  category?: ScrapedCategory | null;
}

/** What the worker API hands to the worker for one leased shop. */
export interface ClaimedShop {
  id: number;
  name: string;
  url: string;
  platform: Platform;
  needsBrowser: boolean;
  /** false = platform never detected; the worker detects it before syncing */
  detected: boolean;
  currency: string;
  adapterConfig: AdapterConfig | null;
  cursor: SyncCursor | null;
}
