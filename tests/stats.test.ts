import { describe, expect, it } from "vitest";
import { normalizeQuery } from "../src/shared/normalize";
import { tileClasses, tileSize } from "../src/lib/masonry";

describe("normalizeQuery", () => {
  it("folds case, diacritics and spacing so the same search counts once", () => {
    expect(normalizeQuery("  Këpucë   NIKE ")).toBe("kepuce nike");
    expect(normalizeQuery("Çanta, lëkure!")).toBe("canta lekure");
  });
  it("handles empty input and caps the length", () => {
    expect(normalizeQuery(undefined)).toBe("");
    expect(normalizeQuery("   ")).toBe("");
    expect(normalizeQuery("a".repeat(300))).toHaveLength(100);
  });
});

describe("masonry tiles", () => {
  it("makes the top 2 large, the next 4 wide and the rest normal", () => {
    expect([0, 1, 2, 5, 6, 12].map(tileSize)).toEqual(["large", "large", "wide", "wide", "normal", "normal"]);
  });
  it("keeps only the top tile large on phones", () => {
    expect(tileClasses("large", 0)).toBe("col-span-2 row-span-2");
    expect(tileClasses("large", 1)).toBe("sm:col-span-2 sm:row-span-2");
    expect(tileClasses("normal", 9)).toBe("");
  });
});
