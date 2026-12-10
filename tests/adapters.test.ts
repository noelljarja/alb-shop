import { describe, expect, it } from "vitest";
import { mapWooProduct, type WooProduct } from "@/scraper/adapters/woocommerce";
import { mapShopifyProduct } from "@/scraper/adapters/shopify";
import { parseListing } from "@/scraper/adapters/custom";

describe("woocommerce mapping", () => {
  const p: WooProduct = {
    id: 42,
    name: "Laptop Lenovo &amp; Çanta",
    permalink: "https://tech.al/produkt/laptop",
    short_description: "<p>Laptop i shpejtë</p>",
    prices: { price: "8999000", regular_price: "9999000", sale_price: "8999000", currency_code: "ALL", currency_minor_unit: 2 },
    images: [{ src: "https://tech.al/l.jpg", thumbnail: "https://tech.al/l-300.jpg" }],
    categories: [
      { id: 1, name: "Uncategorized", slug: "uncategorized" },
      { id: 5, name: "Kompjuter", slug: "kompjuter" },
      { id: 9, name: "Laptopë", slug: "laptope", link: "https://tech.al/kategoria/laptope" },
    ],
    is_in_stock: true,
  };
  it("converts minor units, sale price and deepest category", () => {
    const paths = new Map([[5, ["Kompjuter"]], [9, ["Kompjuter", "Laptopë"]]]);
    expect(mapWooProduct(p, paths, "ALL")).toMatchObject({
      externalId: "42",
      name: "Laptop Lenovo & Çanta",
      price: 99990,
      salePrice: 89990,
      currency: "ALL",
      imageUrl: "https://tech.al/l-300.jpg",
      description: "Laptop i shpejtë",
      category: { externalId: "9", name: "Laptopë", path: "Kompjuter > Laptopë" },
    });
  });
});

describe("shopify mapping", () => {
  it("uses compare_at_price as the regular price", () => {
    const m = mapShopifyProduct(
      { id: 7, title: "Fustan", handle: "fustan", vendor: "Brand", product_type: "Fustane",
        variants: [{ price: "25.00", compare_at_price: "35.00", available: true }], images: [{ src: "https://cdn/f.jpg" }] },
      "https://moda.xk", "EUR");
    expect(m).toMatchObject({ url: "https://moda.xk/products/fustan", price: 35, salePrice: 25, currency: "EUR", category: { name: "Fustane" } });
  });
});

describe("custom listing parser", () => {
  it("extracts items with selectors and next page", () => {
    const html = `<html><body><h1>Celularë</h1>
      <div class="p"><a class="t" href="/p/1">Samsung A55</a><img data-src="/i/1.jpg"><span class="pr">45.000 Lekë</span></div>
      <div class="p"><a class="t" href="/p/2">iPhone 15</a><img src="/i/2.jpg"><span class="pr">120.000 Lekë</span></div>
      <a class="next" href="?page=2">›</a></body></html>`;
    const r = parseListing(html, "https://cel.al/celulare", { item: ".p", name: ".t", link: ".t", price: ".pr", nextPage: "a.next" }, "ALL");
    expect(r.products).toHaveLength(2);
    expect(r.products[0]).toMatchObject({ name: "Samsung A55", url: "https://cel.al/p/1", price: 45000, imageUrl: "https://cel.al/i/1.jpg" });
    expect(r.nextUrl).toBe("https://cel.al/celulare?page=2");
    expect(r.category.name).toBe("Celularë");
  });
});
