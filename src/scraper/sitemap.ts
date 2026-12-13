/**
 * Finding product URLs: sitemaps (robots.txt Sitemap: lines, common paths, sitemap indexes) and, for
 * shops without a useful one, a crawl of the shop's own links.
 */
import * as cheerio from "cheerio";
import { XMLParser } from "fast-xml-parser";
import { extractProduct, idParams, jsonLdNodes, listedProducts, pageId } from "./extract";
import { MAX_SITEMAP_BYTES, type HtmlFetcher, type HttpClient } from "./http";

const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true });
const COMMON_PATHS = [
  "/sitemap.xml",
  "/sitemap_index.xml",
  "/product-sitemap.xml",
  "/sitemap_products_1.xml",
  "/1_index_sitemap.xml", // PrestaShop gsitemap
  "/media/sitemap.xml", // Magento
  "/pub/media/sitemap.xml",
  "/sitemap/sitemap.xml",
  "/index.php?route=extension/feed/google_sitemap", // OpenCart
  "/index.php?route=feed/google_sitemap",
];
const MAX_URLS = 30_000;
const MAX_SITEMAPS = 60;

function locs(node: unknown): string[] {
  if (!node) return [];
  const arr = Array.isArray(node) ? node : [node];
  return arr.map((x) => (typeof x === "object" && x ? String((x as { loc?: unknown }).loc ?? "") : String(x))).filter(Boolean);
}

export function parseSitemap(xml: string): { sitemaps: string[]; urls: string[] } {
  try {
    const doc = parser.parse(xml);
    return { sitemaps: locs(doc?.sitemapindex?.sitemap).map((s) => s.trim()), urls: locs(doc?.urlset?.url).map((s) => s.trim()) };
  } catch {
    return { sitemaps: [], urls: [] };
  }
}

const PRODUCT_SITEMAP = /product|produkt|artikuj|catalog/i;
const NON_PRODUCT_SITEMAP = /post|page|categor|kategori|tag|author|blog|brand|attachment|news|lajme|collection/i;
/** Product categories, tags, brands and attributes: listing pages, even though "product" is in the name. */
const TAXONOMY_SITEMAP = /product[_-]?(cat|tag|brand|type|attribut|collection|shipping)|[/_-]pa_/i;
const NON_PRODUCT_URL =
  /\/(blog|news|lajme|tag|tags|author|category|categories|kategori|kategoria|product-category|product-tag|product-brand|categoria-prodotto|tag-prodotto|brands?|brendi|mark[eë]|marka|collections|pages?|contact|kontakt|about|about[_-]us|rreth|faq|cart|shporta|checkout|account|llogaria|login|register|wishlist|search|kerko)(\.php|\.html)?(\/|$)|\.(jpg|jpeg|png|webp|gif|pdf)$/i;

export interface ProductUrlOptions {
  sitemapUrls?: string[];
  productUrlPattern?: string;
}

export interface SitemapResult {
  /** Likely product pages, sorted for a stable cursor order */
  products: string[];
  /** Category, tag and brand pages: where a crawl can look for products */
  listings: string[];
}

function pathOf(u: string): string {
  try {
    return decodeURI(new URL(u).pathname);
  } catch {
    return u;
  }
}

/** Candidate product URLs from a site's sitemaps. */
export async function collectFromSitemaps(http: HttpClient, siteUrl: string, opts: ProductUrlOptions = {}): Promise<SitemapResult> {
  const origin = new URL(siteUrl).origin;
  const declared = opts.sitemapUrls?.length ? opts.sitemapUrls : ((await http.getRobots(origin))?.getSitemaps() ?? []);
  // Guesses are only tried until one works; sitemaps a site lists itself are all read.
  const guesses = opts.sitemapUrls?.length ? [] : COMMON_PATHS.map((p) => origin + p);

  const seen = new Set<string>();
  const productUrls = new Set<string>();
  const otherUrls = new Set<string>();
  const listings = new Set<string>();
  const queue = [...declared];
  let fetched = 0;
  while (fetched < MAX_SITEMAPS) {
    if (!queue.length) {
      if (productUrls.size || otherUrls.size || !guesses.length) break;
      queue.push(guesses.shift()!);
    }
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    let xml: string;
    try {
      xml = (await http.get(sm, { accept: "application/xml,text/xml,*/*", maxBytes: MAX_SITEMAP_BYTES })).text;
    } catch {
      continue;
    }
    fetched++;
    const { sitemaps, urls } = parseSitemap(xml);
    // Product sitemaps first; obvious non-product ones are skipped.
    const isProduct = (s: string) => PRODUCT_SITEMAP.test(pathOf(s)) && !TAXONOMY_SITEMAP.test(pathOf(s));
    const children = sitemaps.filter((s) => !NON_PRODUCT_SITEMAP.test(pathOf(s)) || PRODUCT_SITEMAP.test(pathOf(s)));
    children.sort((a, b) => Number(isProduct(b)) - Number(isProduct(a)));
    queue.unshift(...children);
    const target = TAXONOMY_SITEMAP.test(pathOf(sm)) ? listings : isProduct(sm) ? productUrls : otherUrls;
    for (const u of urls) {
      if (target.size >= MAX_URLS) break;
      if (u.startsWith("http")) target.add(u);
    }
  }

  const isHome = (u: string) => u.replace(/\/$/, "") === origin;
  let list: string[];
  if (opts.productUrlPattern) {
    const re = new RegExp(opts.productUrlPattern, "i");
    list = [...productUrls, ...otherUrls].filter((u) => re.test(u));
  } else {
    const all = productUrls.size ? productUrls : otherUrls;
    list = [...all].filter((u) => !NON_PRODUCT_URL.test(pathOf(u)) && !isHome(u));
    for (const u of all) if (!isHome(u) && LISTING_HINT.test(pathOf(u))) listings.add(u);
  }
  return { products: stableList(list, opts), listings: preferAlbanian([...listings]) };
}

function stableList(urls: string[], opts: ProductUrlOptions): string[] {
  const unique = preferAlbanian([...new Set(urls)]);
  return (opts.productUrlPattern ? unique : focusOnProductPaths(unique)).sort();
}

/** Path segments that mark a product page on most platforms (/product/x, /produkt/x, /p/x, ...). */
const PRODUCT_PATH = /\/(products?|produkt[ei]?|produktet|artikuj|artikull|item|items|p|dp|shop\/p)\/[^/]+/i;

/**
 * Sitemaps that mix products with categories and pages: when a clear share of URLs follows a product
 * path pattern, keep only those, so the first pages fetched are products rather than catalog pages.
 */
export function focusOnProductPaths(urls: string[]): string[] {
  const hits = urls.filter((u) => PRODUCT_PATH.test(new URL(u).pathname));
  return hits.length >= 10 && hits.length >= urls.length * 0.2 ? hits : urls;
}

const FOREIGN_LANG = new Set(["en", "it", "de", "fr", "mk", "sr", "el", "tr", "ru", "es", "me", "us", "gb"]);

/** Multilingual shops list every product once per language; keep the Albanian (or default) version. */
export function preferAlbanian(urls: string[]): string[] {
  const seg = (u: string) => new URL(u).pathname.split("/")[1]?.toLowerCase() ?? "";
  const hasDefault = urls.some((u) => !FOREIGN_LANG.has(seg(u)));
  return hasDefault ? urls.filter((u) => !FOREIGN_LANG.has(seg(u))) : urls;
}

const LISTING_HINT =
  /categor|kategori|product-category|collections?|shop|dyqan|produkte|products|catalog|brand|brendi|\/c\/|\/page\/\d+|[?&](page|p|pg|cat|category|collection|path)=/i;
const SKIP_URL =
  /\/(cart|shporta|checkout|account|llogaria|login|logout|register|wishlist|compare|my-account|admin|wp-admin|wp-login)(\.php)?(\/|$|\?)|\.(jpg|jpeg|png|webp|gif|pdf|zip|css|js)(\?|$)|^(mailto|tel|javascript|viber|whatsapp):|^#/i;
/** Query parameters that decide which page is shown; tracking, sorting and filters are dropped. */
const PAGE_PARAMS =
  /^(page|p|pg|route|path|id|pid|prod|prod_id|id_product|[a-z]?product(_?id)?|cat|cat_id|category|category_id|id_category|collection)$/i;

export interface CrawlOptions {
  productUrlPattern?: string;
  /** Pages to start from besides the home page */
  seeds?: string[];
  maxPages?: number;
  maxMs?: number;
}

/**
 * Crawl a shop's own links: home page, pages it links to, then listing-looking pages and their
 * pagination. Returns links that may be products (pages read on the way that are not products are left
 * out); the generic adapter keeps those that turn out to be.
 */
export async function crawlForProductUrls(fetchHtml: HtmlFetcher, origin: string, opts: CrawlOptions = {}): Promise<string[]> {
  const { maxPages = 300, maxMs = 8 * 60_000, seeds = [] } = opts;
  const host = new URL(origin).host.replace(/^www\./, "");
  const productRe = opts.productUrlPattern ? new RegExp(opts.productUrlPattern, "i") : null;
  const deadline = Date.now() + maxMs;
  const home = origin + "/";
  const visited = new Set<string>();
  const queued = new Set<string>([home]);
  /** By product, so that the same one linked from several categories is read once. */
  const found = new Map<string, string>();
  const certain = new Set<string>();
  const notProducts = new Set<string>();
  const listings: string[] = [home];
  /** Pages linked from the home page whose address says nothing: tried after the listings. */
  const unclear: string[] = [];
  for (const s of seeds) {
    if (!queued.has(s)) {
      queued.add(s);
      listings.push(s);
    }
  }
  while ((listings.length || unclear.length) && visited.size < maxPages && found.size < MAX_URLS && Date.now() < deadline) {
    const url = (listings.length ? listings : unclear).shift()!;
    visited.add(url);
    let page: { url: string; html: string };
    try {
      page = await fetchHtml(url);
    } catch (err) {
      if (url === home && !seeds.length) throw err;
      continue;
    }
    if (url !== home && !extractProduct(page.html, page.url)) notProducts.add(url);
    const $ = cheerio.load(page.html);
    for (const u of listedProducts(jsonLdNodes($), page.url)) {
      if (new URL(u).host.replace(/^www\./, "") === host && (!productRe || productRe.test(u))) certain.add(u);
    }
    let base = page.url;
    try {
      base = new URL($("base[href]").attr("href") ?? "", page.url).toString();
    } catch {
      /* bad <base> */
    }
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href")!.trim();
      if (SKIP_URL.test(href)) return;
      let u: URL;
      try {
        u = new URL(href, base);
      } catch {
        return;
      }
      if (u.host.replace(/^www\./, "") !== host || !/^https?:$/.test(u.protocol)) return;
      u.hash = "";
      for (const k of [...u.searchParams.keys()]) if (!PAGE_PARAMS.test(k)) u.searchParams.delete(k);
      const abs = u.toString();
      if (abs.replace(/\/$/, "") === origin || SKIP_URL.test(abs)) return;
      const listing = LISTING_HINT.test(u.pathname + u.search) && !PRODUCT_PATH.test(u.pathname);
      if (!queued.has(abs) && (listing || url === home)) {
        queued.add(abs);
        (listing ? listings : unclear).push(abs);
      }
      if (!NON_PRODUCT_URL.test(u.pathname) && (!productRe || productRe.test(abs))) {
        const key = idParams(u) ? pageId(abs) : abs;
        const known = found.get(key);
        if (!known || abs.length < known.length) found.set(key, abs);
      }
    });
  }
  const likely = stableList([...found.values()].filter((u) => !notProducts.has(u)), opts);
  return [...new Set([...certain, ...likely])].sort();
}
