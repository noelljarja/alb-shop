/**
 * Detect a shop's platform and basic info from its homepage and a few probe URLs.
 */
import * as cheerio from "cheerio";
import type { Platform } from "@/shared/types";
import { cleanName, domainOf } from "@/shared/normalize";
import type { HttpClient } from "./http";
import { albanianScore, guessCountry, shippingSignals, type ShippingSignals } from "./language";

export interface DetectResult {
  url: string;
  domain: string;
  name: string;
  logoUrl: string | null;
  platform: Platform;
  needsBrowser: boolean;
  /** Whether the platform's product API answered (woocommerce/shopify) */
  apiConfirmed: boolean;
  currency: string;
  country: "AL" | "XK" | "MK" | "ME";
  languageScore: number;
  shipping: ShippingSignals;
  hasCommerceMarkup: boolean;
}

function abs(u: string | undefined, base: string): string | null {
  if (!u) return null;
  try {
    return new URL(u, base).toString();
  } catch {
    return null;
  }
}

export function detectPlatformFromHtml(html: string, headers?: Headers): Platform {
  const h = html.slice(0, 400_000);
  const powered = `${headers?.get("x-powered-by") ?? ""} ${headers?.get("x-shopid") ?? ""} ${headers?.get("x-shopify-stage") ?? ""}`;
  if (/cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(h) || /shopify/i.test(powered)) return "shopify";
  if (/woocommerce|wc-block|wp-content\/plugins\/woocommerce/i.test(h)) return "woocommerce";
  if (/<meta[^>]+generator[^>]+prestashop|var prestashop\s*=|\/modules\/ps_/i.test(h)) return "prestashop";
  if (/catalog\/view\/theme|route=product\/|route=common\/home/i.test(h)) return "opencart";
  if (/Magento_|mage\/cookies|data-mage-init/i.test(h)) return "magento";
  return "generic";
}

/**
 * Page HTML that carries almost no text but a JS app root is likely client-rendered. Only a hint: the
 * generic adapter finds out by trying (product pages are often readable even when the home page is not).
 */
export function looksClientRendered(html: string): boolean {
  const $ = cheerio.load(html);
  $("script,style,noscript,svg").remove();
  const text = $("body").text().replace(/\s+/g, " ").trim();
  const hasAppRoot = /id=["'](root|app|__next|__nuxt)["']/i.test(html);
  return hasAppRoot && text.length < 400;
}

export async function detectShop(http: HttpClient, inputUrl: string): Promise<DetectResult> {
  const url = /^https?:\/\//i.test(inputUrl) ? inputUrl : `https://${inputUrl}`;
  let res;
  try {
    res = await http.get(url);
  } catch (err) {
    // Some shops only answer on www.
    const u = new URL(url);
    if (u.hostname.startsWith("www.")) throw err;
    u.hostname = `www.${u.hostname}`;
    try {
      res = await http.get(u.toString());
    } catch {
      throw err; // the shop's real address says more than the guess
    }
  }
  const finalUrl = new URL(res.url);
  const origin = finalUrl.origin;
  const html = res.text;
  const $ = cheerio.load(html);
  let platform = detectPlatformFromHtml(html, res.headers);
  let apiConfirmed = false;
  let currency: string | null = null;

  // Probe APIs to confirm (and catch WooCommerce/Shopify sites with unusual themes).
  if (platform === "woocommerce" || platform === "generic") {
    // v1 first, then the unversioned route some sites still expose when v1 is blocked.
    for (const path of ["/wp-json/wc/store/v1/products?per_page=1", "/wp-json/wc/store/products?per_page=1"]) {
      try {
        const { data } = await http.getJson<{ prices?: { currency_code?: string } }[]>(`${origin}${path}`);
        if (Array.isArray(data)) {
          platform = "woocommerce";
          apiConfirmed = true;
          // Shops that hide prices report "0"; their configured currency is often a WooCommerce default.
          const p = data[0]?.prices;
          if (p && Number((p as { price?: string }).price) > 0) currency = p.currency_code ?? null;
          break;
        }
      } catch {
        /* not woocommerce or API disabled */
      }
    }
  }
  if (platform === "shopify" || (platform === "generic" && !apiConfirmed)) {
    try {
      const { data } = await http.getJson<{ products?: unknown[] }>(`${origin}/products.json?limit=1`);
      if (Array.isArray(data.products)) {
        platform = "shopify";
        apiConfirmed = true;
      }
    } catch {
      /* not shopify */
    }
    // A Shopify asset reference alone (embedded widget, copied theme) is not a Shopify store.
    if (platform === "shopify" && !apiConfirmed) platform = "generic";
  }

  $("script,style,noscript,svg").remove();
  const text = $("body").text().replace(/\s+/g, " ");
  const htmlLang = cheerio.load(html)("html").attr("lang") ?? null;
  const shipping = shippingSignals(text);
  const domain = domainOf(finalUrl.toString());
  const $full = cheerio.load(html);
  const siteName =
    $full('meta[property="og:site_name"]').attr("content") ??
    $full("title").first().text().trim().split(/[|\-–—:]/)[0] ??
    domain;
  const logo =
    abs($full('link[rel="apple-touch-icon"]').attr("href"), res.url) ??
    abs($full('link[rel="icon"][sizes]').last().attr("href"), res.url) ??
    abs($full('link[rel="icon"], link[rel="shortcut icon"]').first().attr("href"), res.url) ??
    `${origin}/favicon.ico`;

  if (!currency) {
    if (shipping.lekPrices) currency = "ALL";
    else if (/€|\beur\b/i.test(text)) currency = "EUR";
    else if (/ден|\bmkd\b/i.test(text)) currency = "MKD";
  }
  const country = guessCountry(shipping, domain);

  return {
    url: origin,
    domain,
    name: cleanName(siteName).slice(0, 200) || domain,
    logoUrl: logo,
    platform,
    needsBrowser: !apiConfirmed && looksClientRendered(html),
    apiConfirmed,
    currency: currency ?? (country === "AL" ? "ALL" : country === "MK" ? "MKD" : "EUR"),
    country,
    languageScore: albanianScore(text, htmlLang),
    shipping,
    hasCommerceMarkup:
      apiConfirmed ||
      platform !== "generic" ||
      /add[_-]to[_-]cart|shto n[eë] shport|blej tani|"@type"\s*:\s*"Product"|product:price|itemprop="price"|href="[^"]*\/(cart|shporta|checkout|basket)\b/i.test(html),
  };
}
