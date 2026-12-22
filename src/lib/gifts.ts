/** The gift helper: finds products for a request (understanding and ranking are in src/shared/gifts.ts). */
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, notInArray, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  booleanQuery, buildVocabulary, childrenToo, describe, mergeRequest, nameFit, nextQuestion, NOTHING_LEARNED, parseMessage, rankIdeas, scrub, stem,
  type Asked, type GiftRequest, type Idea, type Learned, type Locale, type Question, type Vocabulary,
} from "@/shared/gifts";
import { normalizeText } from "@/shared/normalize";
import { ensureGiftTables } from "./gift-tables";
import { cardColumns, normalizeCard, type ProductCard } from "./queries";

const { products, shops } = schema;
export const LEARNED_KEY = "giftLearned";

// ---------- what changes rarely, kept in memory ----------

interface Base { at: number; learned: Learned; vocab: Vocabulary; eur: number; categoryIds: Map<string, number[]> }
let base: Base | null = null;

export async function readLearned(): Promise<Learned> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, LEARNED_KEY));
  return { ...NOTHING_LEARNED, ...((row?.value ?? {}) as Partial<Learned>) };
}

export async function saveLearned(learned: Learned) {
  await db.insert(schema.settings).values({ key: LEARNED_KEY, value: learned }).onDuplicateKeyUpdate({ set: { value: learned } });
  base = null;
}

export async function giftBase(): Promise<Base> {
  if (base && Date.now() - base.at < 5 * 60_000) return base;
  const [learned, cats, [eur]] = await Promise.all([
    readLearned(),
    db.select({ id: schema.categories.id, parentId: schema.categories.parentId, slug: schema.categories.slug }).from(schema.categories),
    db.select().from(schema.exchangeRates).where(eq(schema.exchangeRates.currency, "EUR")),
  ]);
  const categoryIds = new Map(cats.map((c) => [c.slug, [c.id, ...cats.filter((x) => x.parentId === c.id).map((x) => x.id)]]));
  base = { at: Date.now(), learned, vocab: buildVocabulary(learned), eur: Number(eur?.rateToAll) || 100, categoryIds };
  return base;
}

// ---------- products for an idea ----------

type Found = ProductCard & { nameNormalized: string; highlightScore: number };

async function query(where: SQL[], limit: number): Promise<Found[]> {
  const rows = await db
    .select({ ...cardColumns, nameNormalized: products.nameNormalized, highlightScore: products.highlightScore })
    .from(products)
    .innerJoin(shops, eq(shops.id, products.shopId))
    .where(and(eq(products.active, true), eq(products.inStock, true), eq(shops.status, "active"), sql`${products.imageUrl} IS NOT NULL`, ...where))
    .orderBy(desc(products.highlightScore), desc(products.id))
    .limit(limit);
  return rows.map(normalizeCard) as Found[];
}

/** Under this a product is a spare part or a sample, not a gift (in Lek). */
const MIN_PRICE = 150;

function priceRange(r: GiftRequest): SQL[] {
  const out = [sql`${products.priceAll} >= ${Math.max(r.min ?? 0, MIN_PRICE)}`];
  if (r.max != null) out.push(sql`${products.priceAll} <= ${r.max}`);
  return out;
}

/** A gift near the budget beats a trifle; without a budget, a usual gift price beats extremes. */
function priceFit(price: number, r: GiftRequest): number {
  if (r.max != null) return price >= r.max * 0.35 ? 0.4 : 0;
  if (r.min != null) return price <= r.min * 3 ? 0.4 : 0;
  return price >= 600 && price <= 9000 ? 0.4 : price > 30_000 ? -0.4 : 0;
}

/**
 * Products whose name fits, best first. The full-text index also holds the shop's category name, so the
 * match is checked on the name itself; only for books, whose titles do not say "novel", the category counts.
 */
export async function findForIdea(idea: Pick<Idea, "searches" | "ages" | "categories">, categoryIds: number[] | null, r: GiftRequest, exclude: number[]): Promise<Found[]> {
  const { searches } = idea;
  const text = booleanQuery(searches);
  const byCategory = idea.categories.length > 0 && idea.categories.every((c) => c === "books");
  const kids = childrenToo(idea, r);
  if (!text || (categoryIds && !categoryIds.length)) return [];
  const where = [sql`MATCH(${products.nameNormalized}, ${products.brand}) AGAINST (${text} IN BOOLEAN MODE)`, ...priceRange(r)];
  if (categoryIds) where.push(inArray(products.categoryId, categoryIds));
  if (exclude.length) where.push(notInArray(products.id, exclude));
  const rows = await query(where, 200);
  return rows
    .map((p) => ({ p, fit: nameFit(byCategory ? p.nameNormalized : normalizeText(p.name), searches, kids) }))
    .filter((x) => x.fit >= 0.5)
    .map((x) => ({ p: x.p, score: x.fit + priceFit(x.p.priceAll ?? 0, r) + x.p.highlightScore / 250 }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

/** A few of them, from different shops and not twice the same thing. */
function pick(found: Found[], n: number): ProductCard[] {
  const out: Found[] = [];
  const start = (p: Found) => p.nameNormalized.split(" ").slice(0, 4).join(" ");
  for (const strict of [true, false]) {
    for (const p of found) {
      if (out.length >= n) break;
      if (out.includes(p) || out.some((o) => o.nameNormalized === p.nameNormalized)) continue;
      if (strict && out.some((o) => o.shopId === p.shopId || start(o) === start(p))) continue;
      out.push(p);
    }
  }
  return out.map(({ nameNormalized: _n, highlightScore: _h, ...card }) => card);
}

// ---------- one message ----------

export interface GiftState extends GiftRequest { asked?: Asked; shownPrice?: number }
export interface GiftGroupResult { idea: string; label: string; items: ProductCard[] }
export interface GiftAnswer {
  id: string;
  state: GiftState;
  understood: string[];
  /** Words the helper did not know. */
  unknown: string[];
  groups: GiftGroupResult[];
  question: Question | null;
  /** nothing = nothing understood; none = understood, but no (more) products. */
  outcome: "found" | "none" | "nothing";
}

const GROUPS = 5;
const PER_GROUP = 2;

export async function answerGift(input: {
  message: string;
  locale: Locale;
  state?: GiftState;
  shownIdeas: string[];
  shownProducts: number[];
}): Promise<GiftAnswer & { fellShort: boolean; stored: string | null }> {
  const { learned, vocab, eur, categoryIds } = await giftBase();
  const { asked, shownPrice, ...before } = input.state ?? ({ interests: [] } as GiftState);
  const parsed = parseMessage(input.message, vocab, eur, asked);
  const request = mergeRequest(before, parsed, shownPrice);
  const more = parsed.intent === "more" || parsed.intent === "cheaper" || parsed.intent === "pricier";
  const known = !!(request.recipient || request.interests.length || request.occasion || request.age);

  const groups: GiftGroupResult[] = [];
  const used = new Set(input.shownProducts);
  const add = (idea: string, label: string, found: Found[]) => {
    const items = pick(found.filter((p) => !used.has(p.id)), PER_GROUP);
    if (!items.length) return;
    items.forEach((p) => used.add(p.id));
    groups.push({ idea, label, items });
  };

  // Whatever the visitor names is searched in all categories, for all ages.
  const free = (searches: string[]) => findForIdea({ searches, ages: [0, 99], categories: [] }, null, request, input.shownProducts);

  // Words the lists do not know ("Barcelona", "Harry Potter"): look for them among the products themselves.
  const words = parsed.unknown.filter((w) => w.length >= 4).slice(0, 4).map(stem);
  if (words.length && parsed.intent !== "restart") {
    let found = words.length > 1 ? await free([words.join(" ")]) : [];
    if (!found.length && (words.length === 1 || !request.interests.length)) found = await free(words);
    if (found.length >= 2) add("search", parsed.unknown.join(" "), found);
  }

  if (known) {
    let ranked = rankIdeas(request, learned);
    // With interests given, ideas for them come first; the general ones only fill up.
    if (request.interests.length) ranked = [...ranked.filter((x) => x.matched), ...ranked.filter((x) => !x.matched).slice(0, 12)];
    if (more) {
      const shown = new Set(input.shownIdeas);
      const fresh = ranked.filter((x) => !shown.has(x.idea.id));
      // Other ideas first; for "cheaper" the same ideas are wanted again.
      ranked = parsed.intent === "more" ? [...fresh, ...ranked.filter((x) => shown.has(x.idea.id))] : ranked;
    }
    const perTheme = new Map<string, number>();
    for (let i = 0; i < Math.min(ranked.length, 40) && groups.length < GROUPS; i += 8) {
      const batch: Idea[] = ranked.slice(i, i + 8).map((x) => x.idea);
      const found = await Promise.all(
        batch.map((idea) => findForIdea(idea, idea.categories.flatMap((c) => categoryIds.get(c) ?? []), request, input.shownProducts)),
      );
      batch.forEach((idea, k) => {
        if (groups.length >= GROUPS) return;
        // Without interests, show different kinds of things.
        const theme = idea.interests[0] ?? idea.id;
        if (!request.interests.length && (perTheme.get(theme) ?? 0) >= 1) return;
        const count = groups.length;
        add(idea.id, input.locale === "en" ? idea.en : idea.sq, found[k]);
        if (groups.length > count) perTheme.set(theme, (perTheme.get(theme) ?? 0) + 1);
      });
    }
  }

  const items = groups.flatMap((g) => g.items);
  const prices = items.map((p) => p.priceAll ?? 0).filter(Boolean).sort((a, b) => a - b);
  const question = nextQuestion(request, input.locale);
  const fellShort = parsed.unknown.length > 0 || (known && items.length < 4);
  return {
    id: randomUUID(),
    state: { ...request, asked: question?.id, shownPrice: prices.length ? prices[Math.floor(prices.length / 2)] : shownPrice },
    understood: describe(request, input.locale),
    unknown: parsed.unknown,
    groups,
    question,
    outcome: groups.length ? "found" : known || words.length ? "none" : "nothing",
    fellShort,
    stored: fellShort ? scrub(input.message, vocab) || null : null,
  };
}

// ---------- storing and rating ----------

export async function recordGiftChat(a: Awaited<ReturnType<typeof answerGift>>, locale: Locale) {
  await ensureGiftTables();
  const { asked: _a, shownPrice: _s, ...request } = a.state;
  await db.insert(schema.giftChats).values({
    id: a.id,
    locale,
    message: a.stored,
    request: request as unknown as Record<string, unknown>,
    ideas: a.groups.map((g) => g.idea),
    results: a.groups.reduce((n, g) => n + g.items.length, 0),
    fellShort: a.fellShort,
  });
}

export const FEEDBACK_REASONS = ["price", "person", "products", "misread"] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];

/** Stores a rating. For a bad answer the message comes along again, because good ones are not kept. */
export async function rateGiftChat(f: { id: string; rating: 1 | -1; reason?: FeedbackReason; message?: string }) {
  await ensureGiftTables();
  const text = f.rating === -1 && f.message ? scrub(f.message, (await giftBase()).vocab) || null : null;
  await db
    .update(schema.giftChats)
    .set({ rating: f.rating, reason: f.rating === -1 ? (f.reason ?? null) : null, ...(text ? { message: text, reviewedAt: null } : {}) })
    // Only a fresh answer can be rated.
    .where(and(eq(schema.giftChats.id, f.id), sql`${schema.giftChats.createdAt} > NOW() - INTERVAL 1 DAY`));
}
