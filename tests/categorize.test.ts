import { describe, expect, it } from "vitest";
import tree from "../data/categories.json";
import { createCategorizer, resolveProductCategory, type CategoryDef } from "@/shared/categorize";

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

  // Real shop paths that the old matcher put in the wrong place.
  it.each([
    ["Lodra > Kuba Ndërtimi", "toys"],
    ["Aksesore per makineri elektrike dhe me bateri > Punto > Punto metali", "power-tools"],
    ["Kopshtaria, gjelberimi dhe bujqesia > Motosharra dhe aksesore > Zinxhira per motosharre", "power-tools"],
    ["Sisteme fiksimi, bulloneri, litare dhe zinxhira > Vida > Vida druri", "hand-tools"],
    ["Instrumenta mates dhe shenjues > Instrumenta mates manual > Nivelues", "hand-tools"],
    ["Pompa uji, motopompa dhe gjeneratore > Pompa uji > Pompe ushqimore", "power-tools"],
    ["Pajisje pune elektrike dhe me bateri > Sharra > Sharra rrethore", "power-tools"],
    ["Shtëpi > Vegla, Bateri & Hekurishte", "home-garden"], // was small-appliances ("hekur" = iron)
    ["Shqipëri > Cikli i ulët > Klasa I", "books"],
    ["Bizhuteri > Byzylykë", "jewelry-watches"],
  ])("path %s → %s", (path, slug) => {
    expect(slugOf(cat.matchPath(path))).toBe(slug);
  });

  // Product names (shops without categories, or names that contradict a broad shop category).
  it.each([
    ["ALE - Fustan-kemishe saten i zi", "womens-clothing"],
    ["ALE - Cante krahu lekure e zeze me nje mini cante", "bags-accessories"],
    ["ALE - Cante dore e zeze me zinxhire dekorative", "bags-accessories"],
    ["Blloqe ndërtimi ylber – Goki", "toys"],
    ["5816266-84E – Zinxhir i gatshem C85 3/8\" për motosharrë", "power-tools"],
    ["Hemani Argan Oil – Vaj Natyral për Flokë", "beauty"],
    ["Mbeshtetese Krahu per Makine", "car-accessories"],
  ])("name %s → %s", (name, slug) => {
    const m = cat.matchProductName(name);
    const s = slugOf(m);
    const parentSlug = s && defs.find((d) => d.slug === s)!.parentId;
    // A name may resolve to the subcategory or, when it says no more, to its top-level category.
    expect([s, parentSlug && defs.find((d) => d.id === parentSlug)!.slug]).toContain(slug);
  });

  it.each([
    ["Men Bags", "bags-accessories"],
    ["Switch 2", "gaming"],
    ["Flamingo > Solucione per Gomat", "tires"],
  ])("path %s → %s", (path, slug) => {
    expect(slugOf(cat.matchPath(path))).toBe(slug);
  });

  it("does not read English 'man' outside fashion", () => {
    expect(slugOf(cat.matchProductName("Battle Royale: Last Man Standing"))).not.toBe("mens-clothing");
  });

  describe("resolveProductCategory", () => {
    const id = (slug: string) => defs.find((d) => d.slug === slug)!.id;
    it("keeps the shop category even when a name word points elsewhere", () => {
      const r = resolveProductCategory(cat, { mapped: id("tires"), name: "Alkool Frenash DOT4 F174" });
      expect(r.categoryId).toBe(id("tires"));
    });
    it("counts a clear contradiction as a conflict", () => {
      const r = resolveProductCategory(cat, { mapped: id("power-tools"), name: "Blloqe ndërtimi ylber – Goki" });
      expect(r.conflict).toBe(true);
      expect(r.categoryId).toBe(id("power-tools"));
    });
    it("goes by name in a mixed shop category", () => {
      const r = resolveProductCategory(cat, { mapped: id("power-tools"), mixed: true, name: "Blloqe ndërtimi ylber – Goki" });
      expect(r.categoryId).toBe(id("toys"));
    });
    it("leaves weak names uncategorized instead of guessing", () => {
      const r = resolveProductCategory(cat, { mapped: null, name: "155/12 – Komplet me 3 meshkuj filetimi DIN 352" });
      expect(r.categoryId).toBeNull();
    });
    it("leaves a product the AI found no category for without one", () => {
      const r = resolveProductCategory(cat, { mapped: id("power-tools"), ai: 0, name: "Shtëpi & Zyre" });
      expect(r.categoryId).toBeNull();
    });
    it("lets an AI answer win", () => {
      const r = resolveProductCategory(cat, { mapped: id("power-tools"), ai: id("toys"), name: "x" });
      expect(r.categoryId).toBe(id("toys"));
    });
  });

  // Live products that the review of December 2026 found in clearly wrong categories (by name alone).
  // The rules may leave them open for the AI; they must not put them in that wrong department.
  it.each([
    ["Shampanjë Dom Pérignon Rosé Vintage 2008 0.75L", "beauty"],
    ["Shampanjë Dom Pérignon Rosé Vintage 2008 0.75L", "gifts-flowers"],
    ["Pianure Elektrike Miele KM 6521 FR", "hobbies"],
    ["Pianure Elektrike Miele KM 6521 FR", "tools-diy"],
    ["Përpunues Ushqimi Multifunksional 10 në 1", "grocery"],
    ["Lëkurë origjinale ngjyrë kafe", "grocery"],
    ["Kabllo për ventilatorë të pajisjeve Noctua NA-SEC1", "tools-diy"],
    ["HP EliteDisplay E243i, 24″ FHD+ IPS LED", "home-garden"],
    ["Filtër privatësie për laptop Natec, 15.6\"", "auto-moto"],
    ["Nuxe Men Gel Douche Multi-Usages", "fashion"],
    ["Samsung Galaxy Watch Ultra 47mm", "fashion"],
  ])("does not put %s in %s", (name, dept) => {
    const m = cat.matchProductName(name);
    expect(m ? slugOf({ categoryId: cat.topOf(m.categoryId)! }) : null).not.toBe(dept);
  });

  // Auto & Moto mistakes found on the live site in December 2026, by product name and by shop category.
  it.each([
    ["Filter Vaji Oe650/2 Audi / Skoda / Vw", "car-parts"],
    ["Filter uji PN 16 F 400", "electrical-plumbing"],
    ["Replacement filter 4in1 Air Purifier", "climate"],
    ["Helmetë Mbrojtëse Industriale e Bardhë", "workwear-safety"],
    ["Bllokuese Helmete Motorri", "motorcycles"],
    ["Motoçiklet për fëmijë e bardhë", "toys"],
    ["Skuter Elektrik Kukirin G2 Ultra", "cycling"],
    ["Goma për rezistencë, e mesme, e kuqe / Toorx", "fitness"],
    ["GOMA CONTINENTAL 205 R14C 109/107P", "tires"],
    ["Syze dielli Ray-Ban Aviator", "eyewear"],
  ])("puts %s in %s", (name, slug) => {
    expect(slugOf(cat.matchProductName(name))).toBe(slug);
    expect(slugOf(cat.matchPath(name))).toBe(slug);
  });

  it.each([
    ["Filter VND ND2-ND32 (1-5 Stop) 67mm SmallRig", "car-parts"],
    ["Helmet për skijim / Marker Bino Pink", "motorcycles"],
    ["Helmet për ciklizëm / SCOTT SUPRA ROAD", "motorcycles"],
    ["SET RROTA MOERMAN RP-B-17837", "tires"],
    ["Motorr Vibrimi - Dridhja per iPhone 8", "motorcycles"],
    ["MOTORR rrotullues TOTAL 1600 W", "motorcycles"],
    ["Vaj motorri 5W-40 4L", "motorcycles"],
  ])("does not put %s in %s", (name, slug) => {
    expect(slugOf(cat.matchPath(name))).not.toBe(slug);
    expect(slugOf(cat.matchProductName(name))).not.toBe(slug);
  });

  it("does not read a shop's generic Helmet or Filter category as Auto & Moto", () => {
    for (const p of ["Helmet", "Helmeta", "Kaska", "Filtra", "Rrota"]) expect(cat.matchPath(p)).toBeNull();
  });

  it("matches word endings, not other words that start the same", () => {
    expect(slugOf(cat.matchPath("Këpucët e grave"))).toBe("shoes");
    expect(slugOf(cat.matchPath("Shampo"))).toBe("haircare");
    expect(slugOf(cat.matchPath("Shampanjë"))).not.toBe("haircare");
  });

  it("still reads words that are unreliable in names in shop category paths", () => {
    expect(slugOf(cat.matchPath("Ushqime > Pasta"))).toBe("food");
  });

  it("returns null for unknown categories", () => {
    expect(cat.matchPath("Oferta speciale")).toBeNull();
  });

  it("falls back to the product name", () => {
    expect(slugOf(cat.matchProductName("Laptop Lenovo IdeaPad 15"))).toBe("computers");
  });
});
