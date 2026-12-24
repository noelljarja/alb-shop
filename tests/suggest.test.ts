import { describe, expect, it } from "vitest";
import { normalizeText } from "@/shared/normalize";
import { distinct, isVague, Lexicon, LexiconBuilder, narrower, otherForm, proposals, typoCost } from "@/shared/suggest";

const builder = new LexiconBuilder();
const many = (n: number, name: string) => {
  for (let i = 0; i < n; i++) builder.add(name, normalizeText(name));
};
many(200, "Telefon Samsung Galaxy");
many(150, "Telefon Apple iPhone 15");
many(120, "Kufje Bluetooth");
many(100, "Këpucë Nike për femra");
many(60, "Çantë shkolle");
many(40, "Çanta plazhi");
many(80, "Laptop Lenovo");
many(50, "Air Fryer");
many(30, "PlayStation 5");
many(30, "TV Samsung 55 inch");
many(2, "Kufie arabe");
const lex = new Lexicon(builder.data());
const top = (q: string, total = 0) => proposals(q, lex, total)[0]?.q;

describe("did you mean", () => {
  it.each([
    ["kufjee", "kufje"],
    ["kfuje", "kufje"],
    ["telfon", "telefon"],
    ["samsumg galaxi", "samsung galaxy"],
    ["laptop lenvo", "laptop lenovo"],
    ["iphone15", "iphone 15"],
    ["airfryer", "air fryer"],
    ["play station 5", "playstation 5"],
    ["ifon", "iphone"],
    ["dua nje telefon te lire", "telefon"],
    ["kepcue", "këpucë"],
  ])("%s → %s", (typed, meant) => expect(top(typed)).toBe(meant));

  it("doubts a rare word only when a common one is very close", () => {
    expect(top("kufie", 2)).toBe("kufje");
    expect(proposals("telefon", lex, 5)).toEqual([]);
    expect(proposals("kufie", lex, 11)).toEqual([]);
  });
  it("tries other forms and shorter searches when real words are never together", () => {
    const all = proposals("çanta shkolle", lex, 0).map((p) => p.q);
    expect(all).toContain("çantë shkolle");
    expect(proposals("kufje samsung nike femra", lex, 0).map((p) => p.q)).toContain("kufje samsung");
    expect(proposals("tv 55 lenovo", lex, 0).map((p) => p.q)).toContain("tv 55");
  });
  it("proposes nothing for nonsense, numbers and empty searches", () => {
    for (const q of ["asdfghjkl", "12345", "", "!!!", "për të"]) expect(proposals(q, lex, 0)).toEqual([]);
    expect(proposals("xqzw 55", lex, 0).map((p) => p.q)).not.toContain("55");
  });
  it("measures typos", () => {
    expect(typoCost("kfuje", "kufje", 2)).toBeCloseTo(0.8);
    expect(typoCost("parfumm", "parfum", 2)).toBeCloseTo(0.6);
    expect(typoCost("laptop", "telefon", 2)).toBe(Infinity);
  });
  it("lists one form of each reading", () => {
    expect(distinct(["telefon", "telefoni", "teflon"])).toEqual(["telefon", "teflon"]);
  });
});

describe("narrower searches", () => {
  it("knows which searches are vague", () => {
    expect(isVague("kufje", 500)).toBe(true);
    expect(isVague("kufje", 20)).toBe(false);
    expect(isVague("iphone 15", 500)).toBe(false);
    expect(isVague("kufje bluetooth samsung", 500)).toBe(false);
  });
  it("reads kinds from the product names, from more than one shop", () => {
    const found = [1, 2, 3, 4].flatMap((shopId) => ["Kufje Bluetooth JBL", "Kufje për fëmijë rozë", "Gaming kufje", "Kufje 2024"].map((name) => ({ name, shopId })));
    found.push(...Array.from({ length: 9 }, () => ({ name: "Kufje Zorvex", shopId: 9 })));
    const out = narrower("kufje", found, lex);
    expect(out).toEqual(expect.arrayContaining(["kufje bluetooth", "gaming kufje"]));
    expect(out.some((q) => q.startsWith("kufje për f"))).toBe(true);
    expect(out.join()).not.toMatch(/zorvex|2024/);
  });
  it("knows the form of a word that shops use more", () => {
    expect(otherForm("çanta", lex)).toBe("çantë");
    expect(otherForm("laptop", lex)).toBeNull();
  });
});
