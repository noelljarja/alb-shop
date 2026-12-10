/** Tile size in the home page category grid, by popularity rank (0 = most popular). */
export type TileSize = "large" | "wide" | "normal";

export function tileSize(rank: number): TileSize {
  if (rank < 2) return "large"; // 2×2
  if (rank < 6) return "wide"; // 2×1
  return "normal"; // 1×1
}

/**
 * Grid classes per size. The grid has 2 columns on phones, where only the top tile is large
 * (two 2×2 tiles would fill the whole screen), and 4–6 columns from tablets up.
 */
export function tileClasses(size: TileSize, rank: number): string {
  if (size === "large") return rank === 0 ? "col-span-2 row-span-2" : "sm:col-span-2 sm:row-span-2";
  if (size === "wide") return "sm:col-span-2";
  return "";
}
