/**
 * The daily learning step of the gift helper (worker/gifts.ts asks Gemini, this side decides).
 * Gemini sees only requests that fell short or were rated bad, and may propose three things: a meaning
 * for an unknown word, a word to ignore, and a new gift idea. Nothing it says goes in unchecked: a word
 * must come from a request, an idea must find real products. Everything can be undone in /admin/gifts.
 */
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildVocabulary, IDEAS, isTag, nameFit, parseMessage, TAG_IDS, type Learned } from "@/shared/gifts";
import { normalizeText, slugify } from "@/shared/normalize";
import type { GiftReviewRequest } from "@/shared/api";
import { ensureGiftTables } from "./gift-tables";
import { findForIdea, giftBase, readLearned, saveLearned } from "./gifts";

const { giftChats } = schema;
const MAX_WORDS = 1000;
const MAX_IDEAS = 300;
/** Products an idea must find to be taken in. */
const MIN_PRODUCTS = 4;

/** Ratings of the last 90 days → a small push up or down per idea. A few votes change little. */
async function ratingWeights(): Promise<Record<string, number>> {
  const rows = await db
    .select({ ideas: giftChats.ideas, rating: giftChats.rating, reason: giftChats.reason })
    .from(giftChats)
    .where(and(isNotNull(giftChats.rating), sql`${giftChats.createdAt} > NOW() - INTERVAL 90 DAY`));
  const sums = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    // "Misread" is about the understanding and "price" about the budget, not about the ideas.
    if (r.rating === -1 && (r.reason === "misread" || r.reason === "price")) continue;
    for (const id of r.ideas) {
      const s = sums.get(id) ?? { sum: 0, n: 0 };
      sums.set(id, { sum: s.sum + r.rating!, n: s.n + 1 });
    }
  }
  const out: Record<string, number> = {};
  for (const [id, { sum, n }] of sums) {
    const w = Math.round(((2 * sum) / (n + 8)) * 100) / 100;
    if (w && id !== "search") out[id] = w;
  }
  return out;
}

/** What Gemini should look at. Also the daily clean-up, because this runs every day. */
export async function getGiftReview() {
  await ensureGiftTables();
  await db.execute(sql`UPDATE gift_chats SET message = NULL WHERE message IS NOT NULL AND created_at < NOW() - INTERVAL 30 DAY`);
  await db.execute(sql`DELETE FROM gift_chats WHERE created_at < NOW() - INTERVAL 180 DAY`);
  const learned = await readLearned();
  await saveLearned({ ...learned, weights: await ratingWeights() });
  const rows = await db
    .select()
    .from(giftChats)
    .where(and(isNotNull(giftChats.message), isNull(giftChats.reviewedAt), or(eq(giftChats.fellShort, true), eq(giftChats.rating, -1))))
    .orderBy(sql`${giftChats.rating} IS NULL`, asc(giftChats.createdAt))
    .limit(60);
  const { categoryIds, vocab, eur } = await giftBase();
  return {
    requests: rows.map((r) => ({
      id: r.id,
      message: r.message!,
      understood: r.request,
      unknown: parseMessage(r.message!, vocab, eur).unknown,
      ideas: r.ideas,
      results: r.results,
      rating: r.rating,
      reason: r.reason,
    })),
    tags: TAG_IDS,
    ideas: [...IDEAS, ...learned.ideas].map((i) => ({ id: i.id, name: i.en })),
    categories: [...categoryIds.keys()],
  };
}

/** Labels are shown to visitors: a short plain name, nothing else. */
const cleanLabel = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return /^[\p{L}][\p{L}\p{N} '’&(),-]{2,39}$/u.test(t) && nameFit(normalizeText(t), [normalizeText(t)]) >= 0 ? t : null;
};

export async function applyGiftReview(req: GiftReviewRequest) {
  await ensureGiftTables();
  const learned: Learned = await readLearned();
  const today = new Date().toISOString().slice(0, 10);
  const reviewed = req.reviewed ?? [];
  const texts = reviewed.length
    ? (await db.select({ message: giftChats.message }).from(giftChats).where(inArray(giftChats.id, reviewed))).map((r) => ` ${normalizeText(r.message ?? "")} `)
    : [];
  let words = 0;
  for (const w of req.words ?? []) {
    const word = normalizeText(w.word);
    const parts = word.split(" ");
    if (word.length < 3 || word.length > 40 || parts.length > 3 || /\d/.test(word)) continue;
    if (w.kind !== "filler" && !isTag(w.kind, w.tag ?? "")) continue;
    if (!texts.some((t) => t.includes(` ${word} `))) continue; // only words people really used
    if (!parseMessage(word, buildVocabulary(learned)).unknown.length) continue; // known already
    learned.words.push({ word: w.prefix && parts.length === 1 && word.length >= 5 ? `${word}*` : word, kind: w.kind, tag: w.kind === "filler" ? "" : w.tag!, at: today });
    words++;
  }

  const { categoryIds } = await giftBase();
  const ids = new Set([...IDEAS, ...learned.ideas].map((i) => i.id));
  const only = (list: string[] | null | undefined, kind: "interest" | "occasion") => [...new Set(list ?? [])].filter((x) => isTag(kind, x));
  let ideas = 0;
  for (const i of req.ideas ?? []) {
    const sq = cleanLabel(i.sq);
    const en = cleanLabel(i.en);
    const id = `x-${slugify(i.en).slice(0, 40)}`;
    const searches = i.searches.map((s) => normalizeText(s)).filter((s) => s.length >= 3 && s.split(" ").length <= 4).slice(0, 6);
    const cats = [...new Set(i.categories)].filter((c) => categoryIds.has(c)).slice(0, 5);
    if (!sq || !en || ids.has(id) || !searches.length || !cats.length) continue;
    const adult = cats.includes("alcohol") || (cats.includes("grocery") && !cats.includes("food"));
    const lo = Math.max(adult ? 18 : 0, Math.min(99, i.ageFrom));
    const hi = Math.max(lo, Math.min(99, i.ageTo));
    const found = await findForIdea({ searches, ages: [lo, hi], categories: cats }, cats.flatMap((c) => categoryIds.get(c)!), { interests: [] }, []);
    if (found.length < MIN_PRODUCTS) continue;
    learned.ideas.push({
      id, sq, en, searches, categories: cats, gender: i.gender ?? null, ages: [lo, hi],
      interests: only(i.interests, "interest"), occasions: only(i.occasions, "occasion"), groups: [], weight: 0, at: today,
    });
    ids.add(id);
    ideas++;
  }
  learned.words = learned.words.slice(-MAX_WORDS);
  learned.ideas = learned.ideas.slice(-MAX_IDEAS);
  await saveLearned(learned);
  if (reviewed.length) await db.update(giftChats).set({ reviewedAt: sql`NOW()` }).where(inArray(giftChats.id, reviewed));
  return { words, ideas };
}

/** Admin: take back something learned. */
export async function forgetLearned(kind: "word" | "idea", key: string) {
  const learned = await readLearned();
  if (kind === "word") learned.words = learned.words.filter((w) => w.word !== key);
  else learned.ideas = learned.ideas.filter((i) => i.id !== key);
  await saveLearned(learned);
}

/** Admin: numbers and the latest requests that did not go well. */
export async function getGiftOverview() {
  await ensureGiftTables();
  const [[totals], problems, learned] = await Promise.all([
    db
      .select({
        requests: sql<number>`COUNT(*)`,
        short: sql<number>`COALESCE(SUM(fell_short), 0)`,
        good: sql<number>`COALESCE(SUM(rating = 1), 0)`,
        bad: sql<number>`COALESCE(SUM(rating = -1), 0)`,
      })
      .from(giftChats)
      .where(sql`${giftChats.createdAt} > NOW() - INTERVAL 30 DAY`),
    db.select().from(giftChats).where(isNotNull(giftChats.message)).orderBy(sql`${giftChats.createdAt} DESC`).limit(50),
    readLearned(),
  ]);
  return { totals, problems, learned };
}
