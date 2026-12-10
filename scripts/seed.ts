/**
 * Seed categories, default exchange rates and the curated shop list. Safe to re-run:
 * existing categories are updated by slug, existing shops (by domain) are left untouched.
 */
import "dotenv/config";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { db, pool, schema } from "../src/db";
import { domainOf, slugify } from "../src/shared/normalize";

type CatNode = { slug: string; nameSq: string; nameEn: string; icon?: string; keywords: string[]; children?: CatNode[] };
type SeedShop = { name: string; url: string; country?: "AL" | "XK" | "MK" | "ME" | "OT"; currency?: string; category?: string; featured?: boolean };

const dataDir = path.resolve(process.cwd(), "data");

async function seedCategories() {
  const tree = JSON.parse(readFileSync(path.join(dataDir, "categories.json"), "utf8")) as CatNode[];
  let sort = 0;
  for (const top of tree) {
    await upsertCategory(top, null, sort++);
    const [row] = await db.select().from(schema.categories).where(eq(schema.categories.slug, top.slug));
    let childSort = 0;
    for (const child of top.children ?? []) await upsertCategory(child, row.id, childSort++);
  }
  console.log(`Categories: ${tree.length} top-level`);
}

async function upsertCategory(c: CatNode, parentId: number | null, sort: number) {
  await db
    .insert(schema.categories)
    .values({ slug: c.slug, nameSq: c.nameSq, nameEn: c.nameEn, icon: c.icon ?? null, keywords: c.keywords, parentId, sort })
    .onDuplicateKeyUpdate({
      set: { nameSq: c.nameSq, nameEn: c.nameEn, icon: c.icon ?? null, keywords: c.keywords, parentId, sort },
    });
}

async function seedRates() {
  const defaults: Record<string, number> = { ALL: 1, EUR: 98, USD: 90, MKD: 1.6, GBP: 115 };
  for (const [currency, rate] of Object.entries(defaults)) {
    await db.insert(schema.exchangeRates).values({ currency, rateToAll: rate }).onDuplicateKeyUpdate({ set: { currency: sql`currency` } });
  }
  console.log("Exchange rates: defaults ensured (maintenance refreshes them daily)");
}

async function seedShops() {
  const file = path.join(dataDir, "seed-shops.json");
  if (!existsSync(file)) return console.log("No data/seed-shops.json, skipping shops");
  const list = JSON.parse(readFileSync(file, "utf8")) as SeedShop[];
  const existing = new Set((await db.select({ d: schema.shops.domain }).from(schema.shops)).map((r) => r.d));
  const slugs = new Set((await db.select({ s: schema.shops.slug }).from(schema.shops)).map((r) => r.s));
  let added = 0;
  for (const s of list) {
    const url = new URL(/^https?:/.test(s.url) ? s.url : `https://${s.url}`).origin;
    const domain = domainOf(url);
    if (existing.has(domain)) continue;
    let slug = slugify(s.name);
    for (let i = 2; slugs.has(slug); i++) slug = `${slugify(s.name)}-${i}`;
    slugs.add(slug);
    existing.add(domain);
    await db.insert(schema.shops).values({
      slug,
      name: s.name,
      url,
      domain,
      country: s.country ?? "AL",
      currency: s.currency ?? (s.country === "XK" || s.country === "ME" || s.country === "OT" ? "EUR" : s.country === "MK" ? "MKD" : "ALL"),
      source: "seed",
      status: "active",
      featured: s.featured ?? false,
    });
    added++;
  }
  console.log(`Shops: ${added} added (${list.length} in seed list)`);
}

async function main() {
  await seedCategories();
  await seedRates();
  await seedShops();
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
