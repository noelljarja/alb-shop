import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { genericAdapter, type AdapterContext } from "@/scraper/adapters";
import { NeedsBrowserError } from "@/scraper/errors";
import { extractProduct, pageId } from "@/scraper/extract";
import { HttpClient, httpHtmlFetcher } from "@/scraper/http";
import { collectFromSitemaps, crawlForProductUrls } from "@/scraper/sitemap";

type Pages = Record<string, string | Buffer>;
let server: Server | undefined;
let shopId = 1000;

/** A shop on localhost. `{o}` in a page is replaced by its origin. */
async function serve(pages: Pages): Promise<string> {
  server = createServer((req, res) => {
    const body = pages[req.url ?? "/"];
    res.statusCode = body === undefined ? 404 : 200;
    res.end(typeof body === "string" ? body.replaceAll("{o}", `http://${req.headers.host}`) : body);
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

const client = () => new HttpClient({ delayMs: 0, retries: 0 });
const urlset = (...u: string[]) => `<urlset>${u.map((x) => `<url><loc>{o}${x}</loc></url>`).join("")}</urlset>`;
const index = (...u: string[]) => `<sitemapindex>${u.map((x) => `<sitemap><loc>{o}${x}</loc></sitemap>`).join("")}</sitemapindex>`;
const productPage = (name: string, price = "191.20€") =>
  `<html><body><header><a href="/cart">Shporta</a></header><div id="main"><h1>${name}</h1><p class="price"><span class="price-new">${price}</span> <span class="price-old">239.00€</span></p><button id="button-cart">Shto në Shportë</button></div></body></html>`;
const ctxFor = (origin: string, extra: Partial<AdapterContext> = {}): AdapterContext => {
  const http = client();
  const shop = { id: shopId++, name: "Test", url: origin, platform: "generic" as const, needsBrowser: false, detected: true, currency: "EUR", adapterConfig: null, cursor: null };
  return { http, plainHtml: httpHtmlFetcher(http), shop, log: () => {}, ...extra };
};

describe("collectFromSitemaps", () => {
  it("reads product-sitemap.xml from the index and keeps taxonomy sitemaps out of the products", async () => {
    const o = await serve({
      "/robots.txt": "User-agent: *\nDisallow: /\nSitemap: {o}/sitemap_index.xml",
      "/sitemap_index.xml": index("/product_cat-sitemap.xml", "/product_tag-sitemap.xml", "/product-sitemap.xml"),
      "/product-sitemap.xml": urlset("/produkt/a/", "/produkt/b/"),
      "/product_cat-sitemap.xml": urlset("/kategoria-e-produktit/x/"),
      "/product_tag-sitemap.xml": urlset("/etiketa/y/"),
    });
    const r = await collectFromSitemaps(client(), o);
    expect(r.products).toEqual([`${o}/produkt/a/`, `${o}/produkt/b/`]);
    expect(r.listings).toContain(`${o}/kategoria-e-produktit/x/`);
  });

  it("unzips .xml.gz sitemaps", async () => {
    const pages: Pages = { "/sitemap.xml": index("/products_1.xml.gz") };
    const o = await serve(pages);
    pages["/products_1.xml.gz"] = gzipSync(urlset("/p/one").replaceAll("{o}", o));
    expect((await collectFromSitemaps(client(), o)).products).toEqual([`${o}/p/one`]);
  });
});

describe("crawlForProductUrls", () => {
  it("keeps the parameter that identifies a product and drops tracking ones", async () => {
    const o = await serve({
      "/": `<a href="product.php?id=1&utm_source=x">1</a><a href="product.php?id=2">2</a><a href="index.php?cat=9">c</a><a href="cart.php">s</a>`,
      "/index.php?cat=9": `<a href="product.php?id=3">3</a>`,
    });
    const urls = await crawlForProductUrls(httpHtmlFetcher(client()), o);
    expect(urls.filter((u) => u.includes("product.php")).sort()).toEqual([1, 2, 3].map((i) => `${o}/product.php?id=${i}`));
    expect(urls.join()).not.toContain("cart.php");
  });
});

describe("extractProduct without markup", () => {
  it("reads the visible name, price and old price", () => {
    const p = extractProduct(productPage("Ore Gant G181013"), "https://ora.com/index.php?route=product/product&product_id=10700", { fallbackCurrency: "EUR" });
    expect(p).toMatchObject({ name: "Ore Gant G181013", price: 239, salePrice: 191.2, currency: "EUR", externalId: "/index.php?product_id=10700" });
  });

  it("ignores listing pages and pages without a cart button", () => {
    const card = `<li><h3>X</h3><span class="price">5 €</span><button class="add-to-cart">Shto në shportë</button></li>`;
    expect(extractProduct(`<h1>Ora</h1><ul>${card.repeat(8)}</ul>`, "https://s.al/ora/pierre-cardin")).toBeNull();
    expect(extractProduct(`<h1>Lajm</h1><p class="price">5 €</p>`, "https://s.al/lajm-i-ri")).toBeNull();
  });

  it("gives product.php?id= pages different ids", () => {
    expect(pageId("https://s.al/product.php?id=1&ref=x")).toBe("/product.php?id=1");
    expect(pageId("https://s.al/produkt/a/")).toBe("/produkt/a/");
  });
});

describe("generic adapter: browser only when needed", () => {
  const app = `<div id="root"></div>`;
  it("stays with plain HTTP when product pages are readable, even if the home page is an empty app", async () => {
    const o = await serve({ "/": app, "/sitemap.xml": urlset("/products/a", "/products/b"), "/products/a": productPage("A"), "/products/b": productPage("B") });
    const ctx = ctxFor(o, { browserHtml: () => Promise.reject(new Error("browser must not be used")) });
    const r = await genericAdapter.fetchPage(ctx, {});
    expect(r.products.map((p) => p.name)).toEqual(["A", "B"]);
    expect(ctx.needsBrowser).toBe(false);
  });

  it("switches to the browser by itself when plain pages are empty", async () => {
    const o = await serve({ "/": app, "/sitemap.xml": urlset("/products/a"), "/products/a": app });
    const ctx = ctxFor(o, { browserHtml: async (url) => ({ url, html: productPage("A") }) });
    expect((await genericAdapter.fetchPage(ctx, {})).products).toHaveLength(1);
    expect(ctx.needsBrowser).toBe(true);
  });

  it("asks for a worker with a browser when there is none here", async () => {
    const o = await serve({ "/": app, "/sitemap.xml": urlset("/products/a"), "/products/a": app });
    await expect(genericAdapter.fetchPage(ctxFor(o), {})).rejects.toBeInstanceOf(NeedsBrowserError);
  });
});

describe("pages that look like products but are not", () => {
  const list = { "@type": "WebPage", mainEntity: { "@type": "ItemList", itemListElement: [{ "@type": "ListItem", url: "https://n.al/categories/ADAPTOR-X", item: { "@type": "Product", name: "X" } }] } };
  const category = `<meta property="og:type" content="product"><meta property="og:title" content="ADAPTOR"><script type="application/ld+json">${JSON.stringify(list)}</script>`;

  it("rejects category pages marked og:type product", () => {
    expect(extractProduct(category, "https://n.al/ADAPTOR.nspx")).toBeNull();
  });

  it("uses the page title when the h1 is the shop's own name", () => {
    const html = `<title>Men's Trousers - Cream | Britelegance</title><h1>Britelegance</h1><div><span class="price">28.21 £</span><button class="add-to-cart">Shto në shportë</button></div>`;
    expect(extractProduct(html, "https://britelegance.com/p/BR-1/")).toMatchObject({ name: "Men's Trousers - Cream", price: 28.21 });
  });
});

describe("crawl extras", () => {
  it("takes products a listing names in its JSON-LD and reads each product once", async () => {
    const ld = `<script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"@type":"ListItem","url":"{o}/categories/X-1","item":{"@type":"Product","name":"X"}}]}</script>`;
    const o = await serve({ "/": `${ld}<a href="/product.php?id=1&cat=2">a</a><a href="/product.php?id=1">b</a>` });
    expect(await crawlForProductUrls(httpHtmlFetcher(client()), o)).toEqual([`${o}/categories/X-1`, `${o}/product.php?id=1`]);
  });
});

describe("generic adapter: prices", () => {
  const noPrice = `<meta property="og:type" content="product"><h1>A</h1>`;
  it("uses the browser when only it shows prices", async () => {
    const o = await serve({ "/": "", "/sitemap.xml": urlset("/products/a"), "/products/a": noPrice });
    const ctx = ctxFor(o, { browserHtml: async (url) => ({ url, html: productPage("A") }) });
    expect((await genericAdapter.fetchPage(ctx, {})).products[0].price).toBe(239);
    expect(ctx.needsBrowser).toBe(true);
  });

  it("still lists products of a shop that shows no prices anywhere", async () => {
    const o = await serve({ "/": "", "/sitemap.xml": urlset("/products/a"), "/products/a": noPrice });
    const r = await genericAdapter.fetchPage(ctxFor(o, { browserHtml: async (url) => ({ url, html: noPrice }) }), {});
    expect(r.products).toMatchObject([{ name: "A", price: null }]);
  });
});

it("does not take a delivery fee or an instalment for the price", () => {
  const html = `<script type="application/ld+json">{"@type":"Product","name":"Adaptor","sku":"1"}</script><h1>Adaptor</h1><div>
    <ul class="addServiceList"><li>Transport <strong class="price">2.000 Lekë</strong></li></ul><span class="pricePerMonth">29</span>
    <span class="productRegularPrice">699</span><span class="boldedPrice">397</span><span class="happyPrice">+ 10 pikë</span><button>Shto në Shportë</button></div>`;
  expect(extractProduct(html, "https://n.al/categories/adaptor")).toMatchObject({ externalId: "1", price: 699, salePrice: 397, currency: "ALL" });
});

it("leaves the price out when it is unclear", () => {
  const html = `<h1>Adaptor</h1><div><span class="price">5 €</span><span class="price">9 €</span><button>Shto në Shportë</button></div>`;
  expect(extractProduct(html, "https://n.al/product/adaptor")).toMatchObject({ name: "Adaptor", price: null, salePrice: null });
});
