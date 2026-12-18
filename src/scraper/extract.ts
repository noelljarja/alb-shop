/**
 * Extract a product from a product page's HTML: JSON-LD first, then OpenGraph/microdata, then (for shops
 * that publish neither) the visible name, price and "add to cart" button.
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

/** Query parameters that identify a product when the path alone does not (product.php?id=12). */
const ID_PARAMS = /^(id|pid|prod|prod_id|id_product|[a-z]?product(_?id)?)$/i;

export function idParams(u: URL): string {
  return [...u.searchParams].filter(([k, v]) => ID_PARAMS.test(k) && v).map(([k, v]) => `${k}=${v}`).sort().join("&");
}

/** Stable id for a product page: its path, plus the product parameter if the address has one. */
export function pageId(url: string): string {
  const u = new URL(url);
  const q = idParams(u);
  return `${u.pathname}${q ? `?${q}` : ""}`.slice(0, 191);
}

/** The canonical URL, unless it is the same for every product (home page, or the product parameter is missing). */
function productUrl(canonical: string | undefined, pageUrl: string): string {
  if (!canonical) return pageUrl;
  const c = new URL(canonical);
  const p = new URL(pageUrl);
  if (c.pathname === "/" && !c.search && p.pathname !== "/") return pageUrl;
  if (c.pathname === p.pathname && idParams(p) && !idParams(c)) return pageUrl;
  return canonical;
}

/** Product addresses a listing page names in its JSON-LD ItemList. */
export function listedProducts(nodes: Json[], pageUrl: string): string[] {
  const lists = nodes.flatMap((n) => [n, n.mainEntity as Json | undefined]).filter((n): n is Json => !!n && typeIs(n, "ItemList"));
  return lists.flatMap((l) =>
    asArray(l.itemListElement as Json | Json[]).flatMap((it) => {
      const item = it?.item as Json | string | undefined;
      if (!item || typeof item !== "object" || !typeIs(item, "Product")) return [];
      return absolutize(str(it.url) ?? str(item.url) ?? str(item["@id"]), pageUrl) ?? [];
    }),
  );
}

/** Some themes put the shop's own name in the h1 of every page. */
function isShopName(text: string, pageUrl: string, siteName?: string): boolean {
  const t = slugify(text).replace(/-/g, "");
  return !!t && (t === slugify(siteName ?? "").replace(/-/g, "") || t === new URL(pageUrl).hostname.replace(/^www\./, "").split(".")[0].replace(/-/g, ""));
}

/** The page title without the shop's name. */
function titleName($: cheerio.CheerioAPI, pageUrl: string, siteName?: string): string {
  const title = $('meta[property="og:title"]').attr("content")?.trim() || $("title").first().text().trim();
  const parts = title.split(/(\s+[|–—-]\s+)/);
  while (parts.length > 1 && isShopName(parts[parts.length - 1], pageUrl, siteName)) parts.splice(-2);
  while (parts.length > 1 && isShopName(parts[0], pageUrl, siteName)) parts.splice(0, 2);
  return parts.join("").trim();
}

export interface ExtractOptions {
  fallbackCurrency?: string;
}

export function extractProduct(html: string, pageUrl: string, opts: ExtractOptions = {}): ScrapedProduct | null {
  const $ = cheerio.load(html);
  const fallbackCurrency = opts.fallbackCurrency ?? "ALL";
  const nodes = jsonLdNodes($);
  const canonical = productUrl(absolutize($('link[rel="canonical"]').attr("href"), pageUrl), pageUrl);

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
      // Some name the product but leave the price to the page itself.
      const visible = price?.amount ? null : extractVisible($, nodes, canonical, pageUrl, currency);
      return {
        externalId: (str(productNode.sku) ?? str(productNode.productID) ?? pageId(canonical)).slice(0, 191),
        name: cleanedName,
        url: absolutize(str(productNode.url), pageUrl) ?? canonical,
        imageUrl: absolutize(imageOf(productNode.image), pageUrl) ?? absolutize($('meta[property="og:image"]').attr("content"), pageUrl) ?? null,
        price: visible?.price ?? price?.amount ?? null,
        salePrice: visible?.salePrice ?? null,
        currency: visible?.currency ?? price?.currency ?? currency,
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
  if (!ogPrice && !microPrice) {
    const visible = extractVisible($, nodes, canonical, pageUrl, fallbackCurrency);
    if (visible) return visible;
    // Some shops call category pages "product" too.
    if (!/product/i.test(ogType) || listedProducts(nodes, pageUrl).length) return null;
  }
  if (new URL(canonical).pathname.replace(/\/(sq|en)?\/?$/, "") === "") return null; // homepage
  const siteName = $('meta[property="og:site_name"]').attr("content")?.trim();
  // The product's own name: not one of a breadcrumb or a nested item (Foleja puts its breadcrumb,
  // "Shtëpi & Zyre > …", inside the product's markup).
  const microName = micro
    ?.find('[itemprop="name"]')
    .filter((_, el) => $(el).closest("[itemscope]")[0] === micro[0] && !$(el).closest('[class*="breadcrumb" i], [aria-label*="breadcrumb" i], nav').length)
    .first();
  const rawName =
    (microName?.attr("content") ?? microName?.text() ?? "").trim() ||
    $("h1").toArray().map((el) => $(el).text().trim()).find((t) => t && !isShopName(t, pageUrl, siteName)) ||
    titleName($, pageUrl, siteName);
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
    externalId: pageId(canonical),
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

const CART_TEXT = /^(shto n[eë] (shport|karroc|kosh)|blej( tani)?$|bli(j|e)? tani|porosit|add to (cart|basket|bag)|buy now)|dhe porosit/i;
const CART_ATTR = /add[_-]?to[_-]?(cart|basket|bag)|button-cart|addtocart|cart[_-]?button/i;
const PRICE_ELS = '[itemprop="price"], ins, del, [class*="price"], [class*="Price"], [id*="price"], [class*="cmim"], [class*="Cmim"], [class*="çmim"]';
const OLD_PRICE = /(^|[\s_-])(old|was)|Old|regular|before|vjet|strike|compare/;
const CURRENCY = /[€£$]|lek|\b(all|eur|euro|den|mkd|usd|gbp)\b/i;
const PRODUCT_URL = /\/(products?|produkt[ei]?|produktet|artikuj|artikull|items?|prod|details?|p|dp)\/[^/]+|product[^/]*\.\w+$|product-details?$/i;
const PAGE_CHROME = "header, footer, nav, aside";
/** Prices that are not the product's: delivery and other services, instalments, the cart total, other products. */
const OTHER_PRICE = ["service", "shipping", "transport", "delivery", "month", "install", "keste", "minicart", "mini-cart", "cart-total", "related", "upsell", "recommend"]
  .map((w) => `[class*="${w}" i]`)
  .join(", ");

/**
 * Product pages without any product markup: find the title, then the smallest block around it that also
 * has a price and a cart button. Listing pages have many cart buttons in that block, so more than a few
 * are only accepted when the address itself looks like a product's.
 */
function extractVisible($: cheerio.CheerioAPI, nodes: Json[], url: string, pageUrl: string, fallbackCurrency: string): ScrapedProduct | null {
  const page = new URL(url);
  if (page.pathname === "/" && !idParams(page)) return null;
  const productLike = PRODUCT_URL.test(page.pathname) || idParams(page) !== "";
  $("script, style, noscript, template").remove();
  const text = (el: Parameters<typeof $>[0]) => $(el as never).text().replace(/\s+/g, " ").trim();

  const cart = $("button, a, input[type=submit], input[type=button]")
    .toArray()
    .filter((el) => {
      const e = $(el);
      return (
        !e.closest(PAGE_CHROME).length &&
        (CART_ATTR.test(`${e.attr("id") ?? ""} ${e.attr("class") ?? ""} ${e.attr("name") ?? ""}`) || CART_TEXT.test((text(el) || (e.attr("value") ?? "")).replace(/^[^\p{L}]+/u, "")))
      );
    });
  if (!cart.length) return null;
  const cartSet = new Set<unknown>(cart);

  const amountOf = (el: Parameters<typeof $>[0]) => {
    const t = text(el);
    if (!t || t.length > 80) return null;
    // "-20%", "+ 10 pikë", "29 / muaj" are not prices.
    if (/pikë|points|muaj|month/i.test(t) || (/[\p{L}%]/u.test(t) && !CURRENCY.test(t))) return null;
    const p = parsePrice(t, fallbackCurrency);
    return p && p.amount > 0 ? p : null;
  };
  const prices = $(PRICE_ELS)
    .toArray()
    .filter((el) => !$(el).closest(PAGE_CHROME).length && !$(el).closest(OTHER_PRICE).not("body, html").length && !$(el).find(PRICE_ELS).length && amountOf(el));
  if (!prices.length) return null;

  const siteName = $('meta[property="og:site_name"]').attr("content")?.trim();
  const titles = $("h1").toArray().filter((el) => text(el) && !isShopName(text(el), pageUrl, siteName));
  const titleEl = titles.find((el) => !$(el).closest("header, footer, nav").length) ?? titles[0];
  let name = titleEl ? text(titleEl) : "";
  if (!name && productLike) name = titleName($, pageUrl, siteName);
  if (!name) return null;

  // The block that belongs to this product.
  let block = titleEl ? $(titleEl).parent() : $("body");
  const holds = () => block.find("*").toArray().some((el) => cartSet.has(el)) && prices.some((el) => block.find(el as never).length > 0);
  while (titleEl && block.length && !block.is("body") && !holds()) block = block.parent();
  if (!block.length || !holds()) return null;
  const carts = block.find("*").toArray().filter((el) => cartSet.has(el)).length;
  if (carts > 3 && !productLike) return null;

  const inBlock = new Set<unknown>(block.find("*").toArray());
  const order = new Map<unknown, number>($("*").toArray().map((el, i) => [el, i]));
  const after = titleEl ? (order.get(titleEl) ?? 0) : 0;
  const mine = prices.filter((el) => inBlock.has(el) && (order.get(el) ?? 0) > after);
  if (!mine.length) return null;
  const isOld = (el: (typeof mine)[number]) =>
    $(el).is("del") || $(el).closest("del").length > 0 || OLD_PRICE.test($(el).attr("class") ?? "") || /Regular/.test($(el).attr("class") ?? "");
  // Only prices close to the first one: later ones belong to related products.
  const firstAt = order.get(mine[0]) ?? 0;
  const near = mine.filter((el) => (order.get(el) ?? 0) - firstAt < 12);
  const currentEl = near.find((el) => !isOld(el)) ?? near[0];
  const current = amountOf(currentEl)!;
  // Several different current prices: no telling which one counts. The site then shows "See price".
  const unclear = new Set(near.filter((el) => !isOld(el)).map((el) => amountOf(el)!.amount)).size > 1;
  const oldEl = near.find(isOld);
  const old = oldEl && oldEl !== currentEl ? amountOf(oldEl) : null;
  const onSale = old != null && old.amount > current.amount;

  const cleaned = cleanName(name);
  if (!cleaned) return null;
  // Some shops share their logo as og:image on every page.
  const usable = (s: string | undefined) => !!s && !s.startsWith("data:") && !/logo|header|icon|banner|placeholder|loader|\.gif/i.test(s.split("/").pop()!) && !/language|flags?\//i.test(s);
  const ogImage = $('meta[property="og:image"]').attr("content");
  const img = usable(ogImage)
    ? ogImage
    : $("img")
        .toArray()
        .filter((el) => inBlock.has(el) || $(el).closest('main, #content, [class*="product"]').length > 0)
        .map((el) => $(el).attr("data-src") || $(el).attr("data-lazy-src") || $(el).attr("src"))
        .find(usable);
  return {
    externalId: pageId(url),
    name: cleaned.slice(0, 500),
    url,
    imageUrl: absolutize(img, pageUrl) ?? null,
    price: unclear ? null : onSale ? old.amount : current.amount,
    salePrice: !unclear && onSale ? current.amount : null,
    currency: current.currency,
    inStock: !/nuk ka n[eë] stok|jasht[eë] stok|pa stok|out of stock|sold out|i shitur/i.test(text(block)),
    brand: null,
    description: ($('meta[property="og:description"]').attr("content") ?? $('meta[name="description"]').attr("content"))?.slice(0, 300) ?? null,
    category: breadcrumbCategory(nodes, pageUrl, cleaned, $),
  };
}
