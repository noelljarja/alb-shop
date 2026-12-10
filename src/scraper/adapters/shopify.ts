/** Shopify public storefront JSON: /products.json?limit=250&page=N */
import type { ScrapedProduct } from "@/shared/types";
import { cleanName, slugify, stripHtml } from "@/shared/normalize";
import { type Adapter, baseUrl } from "./types";

const LIMIT = 250;

export interface ShopifyProduct {
  id: number;
  title: string;
  handle: string;
  vendor?: string;
  product_type?: string;
  body_html?: string;
  variants?: { price: string; compare_at_price?: string | null; available?: boolean }[];
  images?: { src: string }[];
}

export function mapShopifyProduct(p: ShopifyProduct, base: string, currency: string): ScrapedProduct {
  const variants = p.variants ?? [];
  const v = variants.find((x) => x.available) ?? variants[0];
  const price = v ? Number(v.price) : null;
  const compare = v?.compare_at_price ? Number(v.compare_at_price) : null;
  const onSale = price != null && compare != null && compare > price;
  const type = p.product_type?.trim();
  return {
    externalId: String(p.id),
    name: cleanName(p.title),
    url: `${base}/products/${p.handle}`,
    imageUrl: p.images?.[0]?.src ?? null,
    price: onSale ? compare : price,
    salePrice: onSale ? price : null,
    currency,
    inStock: variants.some((x) => x.available !== false),
    brand: p.vendor ? cleanName(p.vendor).slice(0, 150) : null,
    description: p.body_html ? stripHtml(p.body_html, 300) || null : null,
    category: type ? { externalId: `type:${slugify(type)}`, name: cleanName(type), path: cleanName(type) } : null,
  };
}

export const shopifyAdapter: Adapter = {
  name: "shopify",
  async fetchPage(ctx, cursor) {
    const base = baseUrl(ctx.shop);
    const page = cursor.page ?? 1;
    const { data } = await ctx.http.getJson<{ products: ShopifyProduct[] }>(`${base}/products.json?limit=${LIMIT}&page=${page}`);
    const list = data.products ?? [];
    const currency = ctx.shop.adapterConfig?.currency ?? ctx.shop.currency;
    return {
      products: list.map((p) => mapShopifyProduct(p, base, currency)),
      nextCursor: list.length < LIMIT ? null : { ...cursor, page: page + 1 },
      pagesFetched: 1,
    };
  },
};
