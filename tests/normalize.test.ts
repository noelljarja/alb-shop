import { describe, expect, it } from "vitest";
import { normalizeText, parsePrice, slugify, domainOf } from "@/shared/normalize";

describe("parsePrice", () => {
  it.each([
    ["1.200 Lekë", 1200, "ALL"],
    ["1,200 LEK", 1200, "ALL"],
    ["ALL 1,200.00", 1200, "ALL"],
    ["12,50 €", 12.5, "EUR"],
    ["€12.50", 12.5, "EUR"],
    ["1.299,99 €", 1299.99, "EUR"],
    ["2.499,00 ден", 2499, "MKD"],
    ["3 500 L", 3500, "ALL"],
    ["45000", 45000, "ALL"],
    ["1.250.000 Lekë", 1250000, "ALL"],
  ])("%s", (input, amount, currency) => {
    expect(parsePrice(input)).toEqual({ amount, currency });
  });

  it("uses the fallback currency", () => {
    expect(parsePrice("19.90", "EUR")).toEqual({ amount: 19.9, currency: "EUR" });
  });

  it("returns null without digits", () => {
    expect(parsePrice("Kontakto")).toBeNull();
    expect(parsePrice(null)).toBeNull();
  });
});

describe("normalizeText", () => {
  it("strips Albanian diacritics", () => {
    expect(normalizeText("Këpucë Sportive për Fëmijë")).toBe("kepuce sportive per femije");
    expect(normalizeText("Çanta  e Lëkurës!")).toBe("canta e lekures");
  });
});

describe("slugify / domainOf", () => {
  it("makes ascii slugs", () => {
    expect(slugify("Elektronikë & Celularë")).toBe("elektronike-celulare");
  });
  it("extracts the domain", () => {
    expect(domainOf("https://www.Shop.al/path?x=1")).toBe("shop.al");
  });
});
