/**
 * Map a shop's own category path (e.g. "Veshje > Femra > Këpucë") or a product name onto the global
 * category tree.
 *
 * How a path is matched:
 *  1. Every segment gives evidence for top-level categories (a subcategory match counts for its parent).
 *     The first segment is usually the shop's department, so it weighs a little more: in
 *     "Lodra > Kuba ndërtimi" the toys department wins over the word "ndërtimi".
 *  2. Inside the winning top-level category, the subcategory with the best evidence wins, the last
 *     segment weighing most. With no subcategory evidence the top-level category itself is used.
 *
 * Keyword rules (keywords are normalized: lowercase, no diacritics):
 *  - multi-word keywords must appear as whole words, in order;
 *  - words of 5+ letters also match other endings of the same stem ("sharre" → "sharra", "kepuc" →
 *    "kepucet"); shorter ones must match exactly;
 *  - within a segment or name the first matching noun wins (Albanian puts the head noun first:
 *    "Çantë dore lëkure" is a bag), and matches after "për"/"me"/"for"/"with" count less;
 *  - a keyword starting with "~" is a modifier (a gender, an audience) and weighs less than a noun for
 *    the product itself: "Men Bags" is bags, "Femra > Veshje" is still women's clothing;
 *  - a keyword starting with "!" does not count in product names, only in shop category paths: words
 *    like "LED", "kafe" (coffee, or brown), "filter" or "ushqim" (food, or food processor) say too little
 *    about a product on their own. The list comes from reviewing live products (see scripts/name-weak.ts);
 *  - a keyword starting with "@" only counts when the category's parent also matched somewhere in the
 *    path (e.g. kids-clothing has "@veshje": "Fëmijë > Veshje" → kids clothing, plain "Veshje" → fashion).
 */
import { normalizeText } from "./normalize";

export interface CategoryDef {
  id: number;
  parentId: number | null;
  nameSq: string;
  nameEn: string;
  keywords: string[];
}

interface Pattern {
  words: string[];
  /** Per word: the prefix a text word must start with (whole word for short keywords). */
  stems: (string | null)[];
  contextual: boolean;
  /** Strength factor: 1, or less for "~" modifiers. */
  weight: number;
  /** "!": ignored in product names. */
  pathOnly: boolean;
}

interface Prepared {
  def: CategoryDef;
  topId: number;
  patterns: Pattern[];
}

const QUALIFIERS = new Set(["per", "for", "me", "with", "dhe", "and"]);

/** The stem a word of 5+ letters may be matched by: trailing vowels dropped, at least 4 letters left. */
function stemOf(kw: string): string | null {
  if (kw.length < 5) return null;
  const s = kw.replace(/[aeiouy]+$/, "");
  return s.length >= 4 ? s : kw;
}

function toPatterns(def: CategoryDef): Pattern[] {
  // Category names count as keywords, but only whole: "Çanta & Aksesorë" must not make every
  // "Aksesorë …" path fashion.
  // A one-word name whose word is marked "!" ("Ushqime", with "!ushqim") is unreliable in names too.
  const weakStems = new Set(
    def.keywords.filter((k) => /^[@~]*!/.test(k.trim())).map((k) => normalizeText(k.replace(/^[@~!]+/, ""))).map((w) => stemOf(w) ?? w),
  );
  const names = [def.nameSq, def.nameEn].map((n) => {
    const norm = normalizeText(n);
    return !norm.includes(" ") && weakStems.has(stemOf(norm) ?? norm) ? "!" + n : n;
  });
  const raw = [...def.keywords, ...names];
  const seen = new Set<string>();
  const out: Pattern[] = [];
  for (const kw of raw) {
    const flags = /^[@~!]+/.exec(kw.trim())?.[0] ?? "";
    const contextual = flags.includes("@");
    const norm = normalizeText(kw.trim().slice(flags.length).replace(/&/g, " "));
    if (!norm || seen.has(norm + flags)) continue;
    seen.add(norm + flags);
    const words = norm.split(" ").filter(Boolean);
    out.push({ words, stems: words.map(stemOf), contextual, weight: flags.includes("~") ? 0.8 : 1, pathOnly: flags.includes("!") });
  }
  return out;
}

/**
 * What may follow a keyword stem: the vowels the stem dropped, then an Albanian or English ending
 * ("kepuc" → kepuce, kepucet, kepucave; "laptop" → laptopet, laptops). Anything else is another word:
 * "shampo" is not in "shampanje", "piano" not in "pianure".
 */
const ENDING = /^[aeiouy]{0,2}(?:|s|t|n|sh|ja|je|ve|te|ta|ti|ni|ne|in|it|en|et|at|ut|es|ash|esh|ave|eve|ise|isht|ra|rat|ret|rit)$/;

function wordMatches(word: string, kw: string, stem: string | null): boolean {
  return word === kw || (stem != null && word.startsWith(stem) && ENDING.test(word.slice(stem.length)));
}

/**
 * Strength of the best matching pattern in `words` (0 = none). A match at the head of the text is
 * worth about 1; every later word costs a little, and a match after a qualifier ("për", "me"…) about
 * half. Longer, multi-word keywords win ties.
 */
function matchStrength(words: string[], patterns: Pattern[], allowContextual: boolean, inName: boolean): number {
  const qualifierAt = words.findIndex((w) => QUALIFIERS.has(w));
  let best = 0;
  for (const p of patterns) {
    if ((p.contextual && !allowContextual) || (p.pathOnly && inName)) continue;
    const n = p.words.length;
    for (let i = 0; i + n <= words.length; i++) {
      let ok = true;
      for (let j = 0; j < n; j++) {
        if (!wordMatches(words[i + j], p.words[j], p.stems[j])) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const base = qualifierAt >= 0 && i >= qualifierAt ? 0.45 : 1;
      const s = (base - 0.03 * Math.min(i, 10) + 0.04 * (n - 1) + 0.001 * p.words.join(" ").length) * p.weight;
      if (s > best) best = s;
      break; // the earliest match of a pattern is its best
    }
  }
  return best;
}

export interface CategoryMatch {
  categoryId: number;
  score: number;
  /** Evidence for the top-level category alone (about 1 for a head-noun match in one segment). */
  topScore: number;
}

export interface Categorizer {
  matchPath(path: string): CategoryMatch | null;
  matchProductName(name: string): CategoryMatch | null;
  /** Top-level category of a category id (itself when it is top-level). */
  topOf(categoryId: number): number | null;
}

export function createCategorizer(defs: CategoryDef[]): Categorizer {
  const byId = new Map(defs.map((d) => [d.id, d]));
  const prepared: Prepared[] = defs.map((def) => ({ def, topId: def.parentId ?? def.id, patterns: toPatterns(def) }));
  const tops = prepared.filter((p) => p.def.parentId == null);

  /** Match one list of segments: top-level evidence first, then the best subcategory inside it. */
  function matchSegments(segments: string[][], inName = false): CategoryMatch | null {
    if (!segments.length) return null;
    const last = segments.length - 1;

    // Which top-level categories match anywhere (non-contextual): context for "@" keywords.
    const topMatched = new Set<number>();
    for (const p of prepared) {
      if (segments.some((seg) => matchStrength(seg, p.patterns, false, inName) > 0)) topMatched.add(p.topId);
    }
    if (!topMatched.size) return null;

    // 1. Top-level evidence: per segment, the best match of the category or any of its children.
    const strength = (p: Prepared, seg: string[]) => matchStrength(seg, p.patterns, p.def.parentId != null && topMatched.has(p.topId), inName);
    let bestTop: { id: number; score: number } | null = null;
    for (const t of tops) {
      if (!topMatched.has(t.def.id)) continue;
      const family = prepared.filter((p) => p.topId === t.def.id);
      let score = 0;
      segments.forEach((seg, idx) => {
        const s = Math.max(...family.map((p) => strength(p, seg)));
        score += s * (idx === 0 && segments.length > 1 ? 1.15 : 1);
      });
      if (score > 0 && (!bestTop || score > bestTop.score)) bestTop = { id: t.def.id, score };
    }
    if (!bestTop) return null;

    // 2. Subcategory inside it: the last segment weighs most.
    let bestSub: { id: number; score: number } | null = null;
    for (const p of prepared) {
      if (p.def.parentId !== bestTop.id) continue;
      let score = 0;
      segments.forEach((seg, idx) => {
        const s = strength(p, seg);
        if (s) score = Math.max(score, s * (idx === last ? 1 : 0.6 ** (last - idx)));
      });
      if (score > 0 && (!bestSub || score > bestSub.score)) bestSub = { id: p.def.id, score };
    }
    return bestSub
      ? { categoryId: bestSub.id, score: bestTop.score + bestSub.score, topScore: bestTop.score }
      : { categoryId: bestTop.id, score: bestTop.score, topScore: bestTop.score };
  }

  /** Match a category path. Segments are separated by ">", "/", "»", "›" or "|". */
  function matchPath(path: string): CategoryMatch | null {
    const segments = path
      .split(/\s*(?:>|\/|»|›|\|)\s*/)
      .map((s) => normalizeText(s).split(" ").filter(Boolean))
      .filter((s) => s.length);
    return matchSegments(segments);
  }

  /** Match a product name (one segment). Lower confidence than a shop category. */
  function matchProductName(name: string): CategoryMatch | null {
    const words = normalizeText(name).split(" ").filter(Boolean);
    return words.length ? matchSegments([words], true) : null;
  }

  function topOf(categoryId: number): number | null {
    const d = byId.get(categoryId);
    return d ? (d.parentId ?? d.id) : null;
  }

  return { matchPath, matchProductName, topOf };
}

/** A name must match at least this well (head noun, early) to categorize a product or contradict its shop category. */
const NAME_MIN = 0.5;
const NAME_STRONG = 0.85;

export interface ProductCategoryInput {
  /** The shop category's mapping, if any. */
  mapped: number | null;
  /** The shop category holds several departments (AI review, or most of its names disagree): go by name. */
  mixed?: boolean;
  /** A per-product AI answer, which wins over everything: a category id, 0 for "no category fits"
   *  (not a product, or nothing in the tree), null when not asked yet. */
  ai?: number | null;
  name: string;
}

/**
 * The category a product gets: its AI answer (none when the AI said nothing fits); else its shop category's mapping; else (no mapping, or a
 * mixed shop category) what its name clearly says. `conflict` is true when the name clearly points to
 * another department than the shop category: counted per shop category, many conflicts make it mixed
 * and queue it for the AI review. `noConflictTops` are departments whose product names say little
 * (book titles), never counted.
 */
export function resolveProductCategory(c: Categorizer, input: ProductCategoryInput, noConflictTops: ReadonlySet<number> = new Set()) {
  const byName = c.matchProductName(input.name);
  const nameId = byName && byName.topScore >= NAME_MIN ? byName.categoryId : null;
  let conflict = false;
  if (input.mapped != null && byName && byName.topScore >= NAME_STRONG) {
    const mappedTop = c.topOf(input.mapped);
    conflict = mappedTop !== c.topOf(byName.categoryId) && !(mappedTop != null && noConflictTops.has(mappedTop));
  }
  if (input.ai != null) return { categoryId: input.ai || null, conflict };
  if (input.mapped == null) return { categoryId: nameId, conflict };
  if (input.mixed) return { categoryId: nameId ?? input.mapped, conflict };
  return { categoryId: input.mapped, conflict };
}
