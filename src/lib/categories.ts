import { db, schema } from "@/db";
import { createCategorizer, type CategoryDef } from "@/shared/categorize";

/** Top-level categories whose product names say little about the product: names never override them. */
const NO_VETO_SLUGS = new Set(["books-office"]);

let cache: { at: number; categorizer: ReturnType<typeof createCategorizer>; noVetoTops: Set<number> } | null = null;

async function load() {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache;
  const rows = await db.select().from(schema.categories);
  const defs: CategoryDef[] = rows.map((r) => ({ id: r.id, parentId: r.parentId, nameSq: r.nameSq, nameEn: r.nameEn, keywords: r.keywords ?? [] }));
  const noVetoTops = new Set(rows.filter((r) => r.parentId == null && NO_VETO_SLUGS.has(r.slug)).map((r) => r.id));
  cache = { at: Date.now(), categorizer: createCategorizer(defs), noVetoTops };
  return cache;
}

/** Categorizer built from the categories table, cached for 5 minutes. */
export async function getCategorizer() {
  return (await load()).categorizer;
}

/** The categorizer plus the categories product names may not override, for resolveProductCategory. */
export async function getCategoryResolver() {
  const { categorizer, noVetoTops } = await load();
  return { categorizer, noVetoTops };
}

export function invalidateCategorizer() {
  cache = null;
}
