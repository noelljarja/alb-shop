import { describe, expect, it } from "vitest";
import { extractProduct } from "@/scraper/extract";
import { parseSitemap } from "@/scraper/sitemap";
import { albanianScore, shippingSignals } from "@/scraper/language";
import { detectPlatformFromHtml } from "@/scraper/detect";

const productHtml = `<!doctype html><html lang="sq"><head>
<link rel="canonical" href="https://dyqan.al/produkt/kepuce-nike-air">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[
 {"@type":"BreadcrumbList","itemListElement":[
   {"@type":"ListItem","position":1,"name":"Ballina","item":"https://dyqan.al/"},
   {"@type":"ListItem","position":2,"name":"Veshje","item":"https://dyqan.al/veshje/"},
   {"@type":"ListItem","position":3,"name":"Këpucë","item":"https://dyqan.al/veshje/kepuce/"},
   {"@type":"ListItem","position":4,"name":"Këpucë Nike Air"}]},
 {"@type":"Product","name":"Këpucë Nike Air","sku":"NK-123","image":["/img/nike.jpg"],
  "brand":{"@type":"Brand","name":"Nike"},
  "offers":{"@type":"Offer","price":"8500","priceCurrency":"ALL","availability":"https://schema.org/InStock"}}
]}</script></head><body><h1>Këpucë Nike Air</h1></body></html>`;

describe("extractProduct", () => {
  it("reads JSON-LD Product with @graph and breadcrumbs", () => {
    const p = extractProduct(productHtml, "https://dyqan.al/produkt/kepuce-nike-air");
    expect(p).toMatchObject({
      externalId: "NK-123",
      name: "Këpucë Nike Air",
      price: 8500,
      currency: "ALL",
      inStock: true,
      brand: "Nike",
      imageUrl: "https://dyqan.al/img/nike.jpg",
    });
    expect(p?.category).toMatchObject({ name: "Këpucë", path: "Veshje > Këpucë" });
  });

  it("falls back to OpenGraph product tags", () => {
    const html = `<html><head><meta property="og:type" content="product"><meta property="og:title" content="Telefon X">
      <meta property="product:price:amount" content="199.99"><meta property="product:price:currency" content="EUR">
      <meta property="og:image" content="https://cdn.x/t.jpg"></head><body></body></html>`;
    expect(extractProduct(html, "https://shop.xk/p/telefon-x")).toMatchObject({ name: "Telefon X", price: 199.99, currency: "EUR" });
  });

  it("does not take a breadcrumb inside product microdata as the name (Foleja)", () => {
    const html = `<html><head><meta property="og:type" content="product"><meta property="product:price:amount" content="4329">
      <meta property="product:price:currency" content="ALL"></head><body>
      <div class="product-detail" itemscope itemtype="https://schema.org/Product">
        <nav aria-label="breadcrumb"><ol class="breadcrumb">
          <li><a href="/Shtepi-Zyre/"><span class="breadcrumb-title" itemprop="name">Shtëpi & Zyre</span></a></li>
          <li><a href="/Teknike/"><span class="breadcrumb-title" itemprop="name">Teknikë e bardhë</span></a></li>
          <li><span class="breadcrumb-title breadcrumb-product-name" itemprop="name">Humidifikator Xiaomi Smart 2 Lite</span></li>
        </ol></nav>
        <h1 class="product-detail-name">Humidifikator Xiaomi Smart 2 Lite</h1>
      </div></body></html>`;
    expect(extractProduct(html, "https://www.foleja.al/KOM-200193510/Humidifikator-Xiaomi")).toMatchObject({ name: "Humidifikator Xiaomi Smart 2 Lite", price: 4329 });
  });

  it("returns null for non-product pages", () => {
    expect(extractProduct("<html><head><title>Blog</title></head><body>hi</body></html>", "https://a.al/blog")).toBeNull();
  });
});

describe("parseSitemap", () => {
  it("parses index and urlset", () => {
    expect(parseSitemap(`<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap><loc>https://a.al/product-sitemap.xml</loc></sitemap><sitemap><loc>https://a.al/page-sitemap.xml</loc></sitemap></sitemapindex>`).sitemaps)
      .toEqual(["https://a.al/product-sitemap.xml", "https://a.al/page-sitemap.xml"]);
    expect(parseSitemap(`<urlset><url><loc>https://a.al/p/1</loc></url></urlset>`).urls).toEqual(["https://a.al/p/1"]);
  });
});

describe("language heuristics", () => {
  it("scores Albanian text high and English low", () => {
    const sq = "Mirë se vini në dyqanin tonë online. Blej produkte me çmimi më të mirë dhe transport falas për të gjithë Shqipërinë. Shto në shportë dhe porosit tani nga kategoritë tona. ".repeat(3);
    const en = "Welcome to our online store. Buy products at the best price with free shipping. Add to cart and order now from our categories. ".repeat(3);
    expect(albanianScore(sq, "sq-AL")).toBeGreaterThan(70);
    expect(albanianScore(en, "en")).toBeLessThan(20);
  });
  it("detects shipping signals", () => {
    const s = shippingSignals("Dërgesa në Tiranë brenda 24 orësh. Tel: +355 69 123 4567. Çmimi 2.000 Lekë");
    expect(s).toMatchObject({ mentionsAlbania: true, albanianPhone: true, lekPrices: true, deliveryTerms: true });
  });
});

describe("detectPlatformFromHtml", () => {
  it("recognises platforms", () => {
    expect(detectPlatformFromHtml('<link href="/wp-content/plugins/woocommerce/x.css">')).toBe("woocommerce");
    expect(detectPlatformFromHtml('<script src="//cdn.shopify.com/s/x.js">')).toBe("shopify");
    expect(detectPlatformFromHtml('<meta name="generator" content="PrestaShop">')).toBe("prestashop");
    expect(detectPlatformFromHtml("<html><body>plain</body></html>")).toBe("generic");
  });
});

describe("extractProduct: CS-Cart style JSON-LD", () => {
  it("accepts full-URL @type and picks the cheapest positive nested offer", () => {
    const html = `<html><head><script type="application/ld+json">
      {"@context":"http://schema.org/","@type":"http://schema.org/Product","name":"Corape Modal","sku":"A1",
       "image":["https://shop.al/a.png"],
       "offers":[{"@type":"http://schema.org/AggregateOffer","lowPrice":0,"priceCurrency":"ALL","availability":"InStock",
         "offers":[{"@type":"http://schema.org/Offer","price":450,"priceCurrency":"ALL","availability":"InStock"},
                   {"@type":"http://schema.org/Offer","price":0,"priceCurrency":"ALL"}]}]}
    </script></head><body></body></html>`;
    const p = extractProduct(html, "https://shop.al/corape-modal/");
    expect(p?.name).toBe("Corape Modal");
    expect(p?.price).toBe(450);
    expect(p?.currency).toBe("ALL");
    expect(p?.inStock).toBe(true);
  });
});

describe("focusOnProductPaths", () => {
  it("keeps product URLs when the sitemap mixes in catalog pages", async () => {
    const { focusOnProductPaths } = await import("@/scraper/sitemap");
    const products = Array.from({ length: 12 }, (_, i) => `https://shop.al/sq/products/item-${i}`);
    const other = ["https://shop.al/about-us", "https://shop.al/sq/catalog/lodra", "https://shop.al/sq/product-category/x"];
    expect(focusOnProductPaths([...other, ...products])).toEqual(products);
  });
  it("leaves lists without a clear product pattern alone", async () => {
    const { focusOnProductPaths } = await import("@/scraper/sitemap");
    const urls = Array.from({ length: 30 }, (_, i) => `https://shop.al/kepuce-${i}`);
    expect(focusOnProductPaths(urls)).toEqual(urls);
  });
});
