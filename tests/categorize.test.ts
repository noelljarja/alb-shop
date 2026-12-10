import { describe, expect, it } from "vitest";
import tree from "../data/categories.json";
import { createCategorizer, type CategoryDef } from "@/shared/categorize";

type Node = { slug: string; nameSq: string; nameEn: string; keywords: string[]; children?: Node[] };
const defs: (CategoryDef & { slug: string })[] = [];
let id = 1;
for (const top of tree as Node[]) {
  const topId = id++;
  defs.push({ id: topId, parentId: null, slug: top.slug, nameSq: top.nameSq, nameEn: top.nameEn, keywords: top.keywords });
  for (const c of top.children ?? []) defs.push({ id: id++, parentId: topId, slug: c.slug, nameSq: c.nameSq, nameEn: c.nameEn, keywords: c.keywords });
}
const cat = createCategorizer(defs);
const slugOf = (m: { categoryId: number } | null) => (m ? defs.find((d) => d.id === m.categoryId)!.slug : null);

describe("categorizer", () => {
  it.each([
    ["Celularë", "phones-tablets"],
    ["Teknologji > Laptopë", "computers"],
    ["Elektronikë", "electronics"],
    ["Veshje", "fashion"],
    ["Fëmijë > Veshje", "kids-clothing"],
    ["Sport > Këpucë", "sportswear"],
    ["Femra > Këpucë", "shoes"],
    ["Femra > Veshje", "womens-clothing"],
    ["Kujdesi për flokët", "haircare"],
    ["Parfume për meshkuj", "perfumes"],
    ["Shtëpi > Mobilje > Divanë", "furniture"],
    ["Pajisje shtëpiake > Frigoriferë", "large-appliances"],
    ["Lodra", "toys"],
    ["Libra / Romane", "books"],
    ["Ushqim për qen", "pet-food"],
    ["Verëra", "alcohol"],
  ])("%s → %s", (path, slug) => {
    expect(slugOf(cat.matchPath(path))).toBe(slug);
  });

  it("returns null for unknown categories", () => {
    expect(cat.matchPath("Oferta speciale")).toBeNull();
  });

  it("falls back to the product name", () => {
    expect(slugOf(cat.matchProductName("Laptop Lenovo IdeaPad 15"))).toBe("computers");
  });
});
