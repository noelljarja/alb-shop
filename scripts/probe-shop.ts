/**
 * Debug helper: show what the scraper sees for a URL.
 * Usage: npx tsx scripts/probe-shop.ts https://shop.al [productLimit]   (BROWSER=1 to allow the headless browser)
 */
import { browserHtmlFetcher, closeBrowser } from "../src/scraper/browser";
import { HttpClient, httpHtmlFetcher } from "../src/scraper/http";
import { detectShop } from "../src/scraper/detect";
import { adapterFor } from "../src/scraper/adapters";
import type { ClaimedShop } from "../src/shared/types";

async function main() {
  const url = process.argv[2];
  const http = new HttpClient({ delayMs: 600 });
  const d = await detectShop(http, url);
  console.log("detect:", { ...d, shipping: undefined });
  const shop: ClaimedShop = { id: -1, name: d.name, url: d.url, platform: d.platform, needsBrowser: false, detected: true, currency: d.currency, adapterConfig: null, cursor: null };
  const adapter = adapterFor(shop);
  const r = await adapter.fetchPage({ http, plainHtml: httpHtmlFetcher(http), browserHtml: process.env.BROWSER === "1" ? browserHtmlFetcher(http) : undefined, shop, log: console.log }, {});
  console.log(`adapter ${adapter.name}: ${r.products.length} products, next`, r.nextCursor);
  console.log(r.products.slice(0, Number(process.argv[3] ?? 3)));
  await closeBrowser();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
