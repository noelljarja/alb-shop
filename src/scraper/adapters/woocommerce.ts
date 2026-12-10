/**
 * WooCommerce Store API (public, no key): /wp-json/wc/store/v1/products
 * Falls back to ?rest_route= for sites without pretty permalinks.
 */
import type { ScrapedCategory, ScrapedProduct } from "@/shared/types";
import { cleanName, stripHtml } from "@/shared/normalize";
import { HttpError } from "../http";
import { type Adapter, type AdapterContext, baseUrl } from "./types";

const PER_PAGE = 100;

interface WooPrices {
  price: string;
  regular_price: string;
  sale_price: string;
  currency_code: string;
  currency_minor_unit: number;
}
interface WooCategoryRef {
  id: number;
  name: string;
  slug: string;
  link?: string;
}
export interface WooProduct {
  id: number;
  name: string;
  permalink: string;
  sku?: string;
  short_description?: string;
  description?: string;
  prices?: WooPrices;
  images?: { src: string; thumbnail?: string }[];
  categories?: WooCategoryRef[];
  brands?: { name: string }[];
  is_in_stock?: boolean;
}
interface WooCategory {
  id: number;
  name: string;
  slug: string;
  parent: number;
  permalink?: string;
}

/**
 * Ways to reach the Store API, tried in order:
 * v1 (current), legacy (unversioned, older WooCommerce or sites that block v1), query (?rest_route=, no pretty permalinks).
 */
type StoreStyle = "v1" | "legacy" | "query";
const STORE_STYLES: StoreStyle[] = ["v1", "legacy", "query"];

/** Store API URL for a route in the given style. */
function storeUrl(base: string, route: string, params: Record<string, string | number>, style: StoreStyle): string {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  if (style === "v1") return `${base}/wp-json/wc/store/v1/${route}?${qs}`;
  if (style === "legacy") return `${base}/wp-json/wc/store/${route}?${qs}`;
  return `${base}/?rest_route=/wc/store/v1/${route}&${qs}`;
}

/** Per-process memory of which style answered for each shop. */
const styleCache = new Map<number, StoreStyle>();

const IGNORED_CATEGORIES = /^(uncategori[sz]ed|pa kategori|te pa kategorizuara|të pa kategorizuara|other|tjeter|sale|ofert[aë]?|new|te reja)$/i;

export function mapWooProduct(p: WooProduct, categoryPaths: Map<number, string[]>, fallbackCurrency: string): ScrapedProduct {
  const minor = p.prices?.currency_minor_unit ?? 0;
  // "0" means the shop shows no price (catalogue-only items), so it counts as missing.
  const toAmount = (v?: string) => (v && v !== "" && Number(v) > 0 ? Number(v) / 10 ** minor : null);
  const regular = toAmount(p.prices?.regular_price);
  const current = toAmount(p.prices?.price);
  const sale = toAmount(p.prices?.sale_price);
  const onSale = regular != null && sale != null && sale > 0 && sale < regular;

  // Choose the deepest meaningful category.
  let category: ScrapedCategory | null = null;
  let bestDepth = -1;
  for (const c of p.categories ?? []) {
    if (IGNORED_CATEGORIES.test(c.name.trim())) continue;
    const path = categoryPaths.get(c.id) ?? [cleanName(c.name)];
    if (path.length > bestDepth) {
      bestDepth = path.length;
      category = { externalId: String(c.id), name: cleanName(c.name), path: path.join(" > "), url: c.link };
    }
  }

  return {
    externalId: String(p.id),
    name: cleanName(p.name),
    url: p.permalink,
    imageUrl: p.images?.[0]?.thumbnail || p.images?.[0]?.src || null,
    price: onSale ? regular : (current ?? regular),
    salePrice: onSale ? sale : null,
    currency: p.prices?.currency_code || fallbackCurrency,
    inStock: p.is_in_stock ?? true,
    brand: p.brands?.[0]?.name ? cleanName(p.brands[0].name) : null,
    description: p.short_description ? stripHtml(p.short_description, 300) || null : null,
    category,
  };
}

/** Per-process cache of category trees so each shop's categories are fetched once per run. */
const categoryCache = new Map<number, Promise<Map<number, string[]>>>();

async function loadCategoryPaths(ctx: AdapterContext, base: string, style: StoreStyle): Promise<Map<number, string[]>> {
  const all: WooCategory[] = [];
  for (let page = 1; page <= 20; page++) {
    try {
      const { data } = await ctx.http.getJson<WooCategory[]>(storeUrl(base, "products/categories", { per_page: 100, page }, style));
      if (!Array.isArray(data) || !data.length) break;
      all.push(...data);
      if (data.length < 100) break;
    } catch {
      break;
    }
  }
  const byId = new Map(all.map((c) => [c.id, c]));
  const paths = new Map<number, string[]>();
  for (const c of all) {
    const path: string[] = [];
    let cur: WooCategory | undefined = c;
    let guard = 0;
    while (cur && guard++ < 10) {
      path.unshift(cleanName(cur.name));
      cur = cur.parent ? byId.get(cur.parent) : undefined;
    }
    paths.set(c.id, path);
  }
  return paths;
}

export const woocommerceAdapter: Adapter = {
  name: "woocommerce",
  async fetchPage(ctx, cursor) {
    const base = baseUrl(ctx.shop);
    const page = cursor.page ?? 1;
    const known = styleCache.get(ctx.shop.id);
    const styles = known ? [known] : STORE_STYLES;
    let style: StoreStyle = styles[0];
    let data: WooProduct[] | null = null;
    let totalPages: number | null = null;
    for (const [i, s] of styles.entries()) {
      try {
        const res = await ctx.http.getJson<WooProduct[]>(storeUrl(base, "products", { per_page: PER_PAGE, page }, s), {
          okStatuses: [400],
        });
        if (res.res.status === 400) {
          // WooCommerce answers 400 when page is past the end.
          data = [];
        } else {
          data = res.data;
        }
        totalPages = Number(res.res.headers.get("x-wp-totalpages")) || null;
        style = s;
        styleCache.set(ctx.shop.id, s);
        break;
      } catch (err) {
        if (i === styles.length - 1) throw err;
        if (err instanceof HttpError && err.status !== 404 && err.status !== 401 && err.status !== 403) throw err;
      }
    }
    if (!Array.isArray(data)) throw new Error("WooCommerce Store API returned an unexpected response");

    let paths = categoryCache.get(ctx.shop.id);
    if (!paths) {
      paths = loadCategoryPaths(ctx, base, style);
      categoryCache.set(ctx.shop.id, paths);
    }
    const categoryPaths = await paths;
    const products = data.map((p) => mapWooProduct(p, categoryPaths, ctx.shop.currency));
    const done = data.length < PER_PAGE || (totalPages != null && page >= totalPages);
    return { products, nextCursor: done ? null : { ...cursor, page: page + 1 }, pagesFetched: 1 };
  },
};
