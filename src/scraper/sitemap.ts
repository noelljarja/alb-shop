/** Sitemap discovery and parsing (robots.txt Sitemap: lines, common paths, sitemap indexes). */
import * as cheerio from "cheerio";
import { XMLParser } from "fast-xml-parser";
import type { HttpClient } from "./http";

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
const NON_PRODUCT_URL =
  /\/(blog|news|lajme|tag|tags|author|category|categories|kategori|kategoria|product-category|collections|pages?|contact|kontakt|about|rreth|faq|cart|shporta|checkout|account|llogaria|wishlist|search|kerko)(\/|$)|\.(jpg|jpeg|png|webp|gif|pdf)$/i;

export interface ProductUrlOptions {
  sitemapUrls?: string[];
  productUrlPattern?: string;
}

/** Collect candidate product URLs for a site, sorted for a stable cursor order. */
export async function collectProductUrls(http: HttpClient, siteUrl: string, opts: ProductUrlOptions = {}): Promise<string[]> {
  const origin = new URL(siteUrl).origin;
  let roots = opts.sitemapUrls?.length ? opts.sitemapUrls : [];
  if (!roots.length) {
    const robots = await http.getRobots(origin);
    roots = robots?.getSitemaps() ?? [];
  }
  if (!roots.length) roots = COMMON_PATHS.map((p) => origin + p);

  const seen = new Set<string>();
  const productUrls = new Set<string>();
  const otherUrls = new Set<string>();
  const queue = [...roots];
  let fetched = 0;
  let foundAny = false;
  while (queue.length && fetched < MAX_SITEMAPS) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    if (/\.gz$/i.test(sm)) continue;
    let xml: string;
    try {
      xml = (await http.get(sm, { accept: "application/xml,text/xml,*/*" })).text;
    } catch {
      continue;
    }
    fetched++;
    const { sitemaps, urls } = parseSitemap(xml);
    if (sitemaps.length || urls.length) foundAny = true;
    // Visit product sitemaps first and skip obvious non-product ones.
    const children = sitemaps.filter((s) => !NON_PRODUCT_SITEMAP.test(s) || PRODUCT_SITEMAP.test(s));
    children.sort((a, b) => Number(PRODUCT_SITEMAP.test(b)) - Number(PRODUCT_SITEMAP.test(a)));
    queue.unshift(...children);
    const target = PRODUCT_SITEMAP.test(sm) ? productUrls : otherUrls;
    for (const u of urls) {
      if (target.size >= MAX_URLS) break;
      target.add(u);
    }
    // Once a site's root sitemap is found, don't keep probing the other common paths.
    if (foundAny && !opts.sitemapUrls?.length) {
      for (let i = queue.length - 1; i >= 0; i--) if (COMMON_PATHS.some((p) => queue[i] === origin + p)) queue.splice(i, 1);
    }
  }

  let list: string[];
  if (opts.productUrlPattern) {
    const re = new RegExp(opts.productUrlPattern, "i");
    list = [...productUrls, ...otherUrls].filter((u) => re.test(u));
  } else if (productUrls.size) {
    list = [...productUrls];
  } else {
    list = [...otherUrls].filter((u) => !NON_PRODUCT_URL.test(new URL(u, origin).pathname) && u.replace(/\/$/, "") !== origin);
  }
  if (!list.length && !opts.sitemapUrls?.length) {
    list = await crawlForProductUrls(http, origin, opts.productUrlPattern);
  }
  const unique = preferAlbanian([...new Set(list)].filter((u) => u.startsWith("http")));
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

const LISTING_HINT = /categor|kategori|product-category|collections?|shop|dyqan|produkte|products|catalog|\/c\/|[?&](page|p)=\d+|\/page\/\d+/i;
const SKIP_URL = /\/(cart|shporta|checkout|account|llogaria|login|register|wishlist|compare|my-account)(\/|$|\?)|\.(jpg|jpeg|png|webp|gif|pdf|zip|css|js)(\?|$)|^mailto:|^tel:|#/i;

/**
 * Fallback for shops without a sitemap: breadth-first crawl of the homepage and listing-looking pages,
 * collecting internal links. The generic adapter keeps only pages that turn out to be products.
 */
export async function crawlForProductUrls(http: HttpClient, origin: string, productUrlPattern?: string, maxPages = 60): Promise<string[]> {
  const host = new URL(origin).host.replace(/^www\./, "");
  const productRe = productUrlPattern ? new RegExp(productUrlPattern, "i") : null;
  const visited = new Set<string>();
  const found = new Set<string>();
  const queue: string[] = [origin + "/"];
  while (queue.length && visited.size < maxPages && found.size < MAX_URLS) {
    const url = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);
    let html: string;
    try {
      const res = await http.get(url);
      if (!/html/i.test(res.headers.get("content-type") ?? "html")) continue;
      html = res.text;
    } catch {
      continue;
    }
    const $ = cheerio.load(html);
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href")!;
      if (SKIP_URL.test(href)) return;
      let u: URL;
      try {
        u = new URL(href, url);
      } catch {
        return;
      }
      if (u.host.replace(/^www\./, "") !== host || !/^https?:$/.test(u.protocol)) return;
      u.hash = "";
      // Drop tracking/sort params, keep pagination.
      for (const k of [...u.searchParams.keys()]) if (!/^(page|p|pg|route|product_id|id_product|path|category_id|id_category)$/i.test(k)) u.searchParams.delete(k);
      const abs = u.toString();
      if (abs.replace(/\/$/, "") === origin) return;
      if (LISTING_HINT.test(u.pathname + u.search) && !visited.has(abs)) queue.push(abs);
      if (!NON_PRODUCT_URL.test(u.pathname) && (!productRe || productRe.test(abs))) found.add(abs);
    });
  }
  return [...found];
}
