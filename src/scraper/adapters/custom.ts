/**
 * Custom adapter: admin-defined CSS selectors over listing pages, following a "next page" link.
 */
import * as cheerio from "cheerio";
import type { CustomSelectors, ScrapedCategory, ScrapedProduct } from "@/shared/types";
import { cleanName, parsePrice, slugify } from "@/shared/normalize";
import { NeedsBrowserError } from "../errors";
import type { Adapter } from "./types";

const MAX_PAGES_PER_LISTING = 200;

function abs(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined;
  try {
    return new URL(u, base).toString();
  } catch {
    return undefined;
  }
}

/** Parse one listing page with the given selectors. Exported for the admin "Test preview". */
export function parseListing(
  html: string,
  pageUrl: string,
  sel: CustomSelectors,
  currency: string,
): { products: ScrapedProduct[]; nextUrl: string | null; category: ScrapedCategory } {
  const $ = cheerio.load(html);
  const title = cleanName($("h1").first().text() || $("title").first().text() || new URL(pageUrl).pathname);
  const category: ScrapedCategory = { externalId: `list:${slugify(new URL(pageUrl).pathname)}`.slice(0, 191), name: title.slice(0, 255), url: pageUrl };
  const products: ScrapedProduct[] = [];
  $(sel.item).each((_, el) => {
    const item = $(el);
    const linkEl = sel.link === ":self" ? item : item.find(sel.link).first();
    const url = abs(linkEl.attr("href"), pageUrl);
    const name = cleanName((sel.name === sel.link ? linkEl.attr("title") || linkEl.text() : item.find(sel.name).first().text()) || "");
    if (!url || !name) return;
    const imgEl = sel.image ? item.find(sel.image).first() : item.find("img").first();
    const img = imgEl.attr("data-src") || imgEl.attr("data-lazy-src") || imgEl.attr("src") || imgEl.attr("srcset")?.split(" ")[0];
    const priceText = sel.price ? item.find(sel.price).first().text() : "";
    const saleText = sel.salePrice ? item.find(sel.salePrice).first().text() : "";
    const price = parsePrice(priceText, currency);
    const sale = parsePrice(saleText, currency);
    const onSale = price && sale && sale.amount < price.amount;
    products.push({
      externalId: new URL(url).pathname.slice(0, 191),
      name,
      url,
      imageUrl: abs(img, pageUrl) ?? null,
      price: price?.amount ?? sale?.amount ?? null,
      salePrice: onSale ? sale!.amount : null,
      currency: price?.currency ?? sale?.currency ?? currency,
      inStock: sel.outOfStock ? item.find(sel.outOfStock).length === 0 : true,
      category,
    });
  });
  const nextUrl = sel.nextPage ? abs($(sel.nextPage).first().attr("href"), pageUrl) ?? null : null;
  return { products, nextUrl: nextUrl && nextUrl !== pageUrl ? nextUrl : null, category };
}

export const customAdapter: Adapter = {
  name: "custom",
  async fetchPage(ctx, cursor) {
    const cfg = ctx.shop.adapterConfig;
    const listings = cfg?.listingUrls ?? [];
    if (!cfg?.selectors || !listings.length) throw new Error("Custom adapter needs listing URLs and selectors");
    const listingIndex = cursor.listingIndex ?? 0;
    if (listingIndex >= listings.length) return { products: [], nextCursor: null, pagesFetched: 0 };
    const url = cursor.nextUrl ?? listings[listingIndex];
    const pageNo = cursor.page ?? 1;
    const read = async (fetchHtml: typeof ctx.plainHtml) => {
      const page = await fetchHtml(url);
      return parseListing(page.html, page.url, cfg.selectors!, cfg.currency ?? ctx.shop.currency);
    };
    // Once a listing had to be read with the browser, the rest is too.
    const useBrowser = ctx.needsBrowser ?? ((listingIndex > 0 || pageNo > 1) && ctx.shop.needsBrowser);
    let result = await read(useBrowser && ctx.browserHtml ? ctx.browserHtml : ctx.plainHtml);
    if (!result.products.length && !useBrowser && listingIndex === 0 && pageNo === 1) {
      if (!ctx.browserHtml) throw new NeedsBrowserError("The selectors match nothing without a browser");
      result = await read(ctx.browserHtml);
      ctx.needsBrowser = result.products.length > 0;
    } else {
      ctx.needsBrowser = useBrowser;
    }
    const { products, nextUrl } = result;
    const moreInListing = nextUrl && products.length > 0 && pageNo < MAX_PAGES_PER_LISTING;
    let nextCursor;
    if (moreInListing) nextCursor = { ...cursor, listingIndex, nextUrl, page: pageNo + 1 };
    else if (listingIndex + 1 < listings.length) nextCursor = { ...cursor, listingIndex: listingIndex + 1, nextUrl: null, page: 1 };
    else nextCursor = null;
    return { products, nextCursor, pagesFetched: 1 };
  },
};
