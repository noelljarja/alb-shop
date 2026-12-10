/**
 * Extract a product from a product page's HTML: JSON-LD first, then OpenGraph/microdata.
 */
import * as cheerio from "cheerio";
import type { ScrapedCategory, ScrapedProduct } from "@/shared/types";
import { cleanName, parsePrice, slugify, stripHtml } from "@/shared/normalize";

type Json = Record<string, unknown>;

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function typeIs(node: Json, type: string): boolean {
  const t = node["@type"];
  // Types may be written in full ("http://schema.org/Product", CS-Cart does this).
  return asArray(t as string | string[]).some(
    (x) => typeof x === "string" && x.replace(/^https?:\/\/schema\.org\//i, "").toLowerCase() === type.toLowerCase(),
  );
}

/**
 * Pick the offer to show: AggregateOffers are expanded into their nested offers, and the cheapest offer with a
 * positive price wins (variants often list "0" for unpriced options).
 */
function pickOffer(offers: Json[]): { offer: Json; priceRaw: unknown; spec?: Json } {
  const flat: Json[] = [];
  for (const o of offers) {
    flat.push(o);
    if (Array.isArray(o.offers) || (o.offers && typeof o.offers === "object")) flat.push(...asArray(o.offers as Json | Json[]));
  }
  let best: { offer: Json; priceRaw: unknown; spec?: Json; n: number } | null = null;
  for (const o of flat) {
    const spec = asArray(o.priceSpecification as Json | Json[])[0];
    const raw = o.price ?? o.lowPrice ?? spec?.price;
    const n = Number(String(raw ?? "").replace(/[^\d.]/g, ""));
    if (raw != null && n > 0 && (!best || n < best.n)) best = { offer: o, priceRaw: raw, spec, n };
  }
  if (best) return best;
  const first = flat[0] ?? {};
  return { offer: first, priceRaw: null, spec: asArray(first.priceSpecification as Json | Json[])[0] };
}

/** Parse every JSON-LD block and flatten @graph containers into a list of nodes. */
export function jsonLdNodes($: cheerio.CheerioAPI): Json[] {
  const nodes: Json[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      try {
        // Some sites put raw newlines or trailing commas in JSON-LD.
        parsed = JSON.parse(raw.replace(/[\r\n\t]+/g, " ").replace(/,\s*([}\]])/g, "$1"));
      } catch {
        return;
      }
    }
    const stack = asArray(parsed as Json | Json[]);
    while (stack.length) {
      const n = stack.shift();
      if (!n || typeof n !== "object") continue;
      nodes.push(n);
      if (Array.isArray(n["@graph"])) stack.push(...(n["@graph"] as Json[]));
    }
  });
  return nodes;
}

function str(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (typeof v === "string") return v.trim() || undefined;
  if (typeof v === "number") return String(v);
  if (typeof v === "object" && v && "name" in v) return str((v as Json).name);
  return undefined;
}

function imageOf(v: unknown): string | undefined {
  for (const item of asArray(v as unknown)) {
    if (typeof item === "string" && item) return item;
    if (item && typeof item === "object") {
      const u = str((item as Json).url) ?? str((item as Json).contentUrl);
      if (u) return u;
    }
  }
  return undefined;
}

function absolutize(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined;
  try {
    return new URL(u, base).toString();
  } catch {
    return undefined;
  }
}

function availabilityInStock(v: unknown): boolean | undefined {
  const s = str(v);
  if (!s) return undefined;
  return !/OutOfStock|SoldOut|Discontinued/i.test(s);
}

/** Category from a BreadcrumbList: the crumb before the product itself. */
function breadcrumbCategory(nodes: Json[], pageUrl: string, productName: string, $?: cheerio.CheerioAPI): ScrapedCategory | null {
  const bc = nodes.find((n) => typeIs(n, "BreadcrumbList"));
  let items: { name?: string; url?: string }[] = [];
  if (bc) {
    items = asArray(bc.itemListElement as Json[])
      .map((it) => {
        const item = it.item as Json | string | undefined;
        const name = str(it.name) ?? (typeof item === "object" ? str(item?.name) : undefined);
        const url = typeof item === "string" ? item : str(item?.["@id"]) ?? str(item?.url);
        return { pos: Number(it.position ?? 0), name: name ? cleanName(name) : undefined, url };
      })
      .filter((x) => x.name)
      .sort((a, b) => a.pos - b.pos);
  } else if ($) {
    // HTML breadcrumbs: <nav class="breadcrumb"> / <ol class="breadcrumbs"> with links.
    const root = $('[class*="breadcrumb"], [itemtype*="BreadcrumbList"]').first();
    root.find("a").each((_, a) => {
      const name = cleanName($(a).text());
      if (name) items.push({ name, url: $(a).attr("href") });
    });
  }
  // Drop leading generic crumbs ("Home", "Ballina", "Catalog", ...) and the product itself.
  const GENERIC = /^(home|homepage|ballina|kreu|faqja kryesore|shop|dyqani|kryefaqja|fillimi|catalog|katalogu?|produktet|products|të gjitha produktet|te gjitha produktet|all products)$/i;
  let start = 0;
  while (start < items.length - 1 && GENERIC.test(items[start].name!)) start++;
  const crumbs = items.slice(start).filter((c) => c.name !== productName && c.name!.length < 80);
  if (!crumbs.length) return null;
  const last = crumbs[crumbs.length - 1];
  const path = crumbs.map((c) => c.name).join(" > ");
  return { externalId: `bc:${slugify(path)}`.slice(0, 191), name: last.name!, path, url: absolutize(last.url, pageUrl) };
}

export interface ExtractOptions {
  fallbackCurrency?: string;
}

export function extractProduct(html: string, pageUrl: string, opts: ExtractOptions = {}): ScrapedProduct | null {
  const $ = cheerio.load(html);
  const fallbackCurrency = opts.fallbackCurrency ?? "ALL";
  const nodes = jsonLdNodes($);
  const canonical = absolutize($('link[rel="canonical"]').attr("href"), pageUrl) ?? pageUrl;

  const productNode = nodes.find((n) => typeIs(n, "Product") || typeIs(n, "ProductGroup"));
  if (productNode) {
    const name = str(productNode.name);
    if (name) {
      let offers = asArray(productNode.offers as Json | Json[]);
      if (!offers.length && Array.isArray(productNode.hasVariant)) {
        offers = (productNode.hasVariant as Json[]).flatMap((v) => asArray(v.offers as Json | Json[]));
      }
      const { offer, priceRaw, spec } = pickOffer(offers);
      const currency = str(offer.priceCurrency) ?? str(spec?.priceCurrency) ?? fallbackCurrency;
      const price = priceRaw != null ? parsePrice(String(priceRaw), currency) : null;
      // Most sites publish only the current (possibly discounted) price in JSON-LD.
      const cleanedName = cleanName(name);
      return {
        externalId: (str(productNode.sku) ?? str(productNode.productID) ?? new URL(canonical).pathname).slice(0, 191),
        name: cleanedName,
        url: absolutize(str(productNode.url), pageUrl) ?? canonical,
        imageUrl: absolutize(imageOf(productNode.image), pageUrl) ?? absolutize($('meta[property="og:image"]').attr("content"), pageUrl) ?? null,
        price: price?.amount ?? null,
        salePrice: null,
        currency: price?.currency ?? currency,
        inStock: availabilityInStock(offer.availability) ?? true,
        brand: str(productNode.brand) ? cleanName(str(productNode.brand)!).slice(0, 150) : null,
        description: str(productNode.description) ? stripHtml(str(productNode.description)!, 300) : null,
        category: breadcrumbCategory(nodes, pageUrl, cleanedName, $),
      };
    }
  }

  // Fallback: OpenGraph product tags, or microdata when the page holds exactly one Product (not a listing).
  const ogType = $('meta[property="og:type"]').attr("content") ?? "";
  const ogPrice = $('meta[property="product:price:amount"], meta[property="og:price:amount"]').attr("content");
  const microProducts = $('[itemtype*="schema.org/Product"]');
  const micro = microProducts.length === 1 ? microProducts.first() : null;
  const microPriceEl = micro?.find('[itemprop="price"]').first();
  const microPrice = microPriceEl?.length ? (microPriceEl.attr("content") ?? microPriceEl.text()) : undefined;
  if (!/product/i.test(ogType) && !ogPrice && !microPrice) return null;
  if (new URL(canonical).pathname.replace(/\/(sq|en)?\/?$/, "") === "") return null; // homepage
  const siteName = $('meta[property="og:site_name"]').attr("content")?.trim();
  const rawName =
    micro?.find('[itemprop="name"]').first().text() ||
    $("h1").first().text() ||
    $('meta[property="og:title"]').attr("content") ||
    "";
  // Strip a trailing " - Site name" / " | Site name".
  const name = siteName ? rawName.replace(new RegExp(`\\s*[-|–]\\s*${siteName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"), "") : rawName;
  if (!name?.trim()) return null;
  const currency =
    $('meta[property="product:price:currency"], meta[property="og:price:currency"]').attr("content") ??
    $('[itemprop="priceCurrency"]').first().attr("content") ??
    fallbackCurrency;
  const price = parsePrice(ogPrice ?? microPrice, currency);
  const avail = $('meta[property="product:availability"], meta[property="og:availability"]').attr("content");
  return {
    externalId: new URL(canonical).pathname.slice(0, 191),
    name: cleanName(name),
    url: canonical,
    imageUrl: absolutize($('meta[property="og:image"]').attr("content"), pageUrl) ?? null,
    price: price?.amount ?? null,
    salePrice: null,
    currency: price?.currency ?? currency,
    inStock: avail ? !/out ?of ?stock|oos/i.test(avail) : true,
    brand: null,
    description: $('meta[property="og:description"]').attr("content")?.slice(0, 300) ?? null,
    category: breadcrumbCategory(nodes, pageUrl, cleanName(name), $),
  };
}
