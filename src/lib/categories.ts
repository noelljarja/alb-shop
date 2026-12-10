import { db, schema } from "@/db";
import { createCategorizer, type CategoryDef } from "@/shared/categorize";

let cache: { at: number; categorizer: ReturnType<typeof createCategorizer>; defs: CategoryDef[] } | null = null;

/** Categorizer built from the categories table, cached for 5 minutes. */
export async function getCategorizer() {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.categorizer;
  const rows = await db.select().from(schema.categories);
  const defs: CategoryDef[] = rows.map((r) => ({ id: r.id, parentId: r.parentId, nameSq: r.nameSq, nameEn: r.nameEn, keywords: r.keywords ?? [] }));
  cache = { at: Date.now(), categorizer: createCategorizer(defs), defs };
  return cache.categorizer;
}

export function invalidateCategorizer() {
  cache = null;
}
