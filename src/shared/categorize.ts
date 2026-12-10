/**
 * Map a shop's own category path (e.g. "Veshje > Femra > Këpucë") onto the global category tree.
 *
 * Keyword rules (keywords are normalized: lowercase, no diacritics):
 *  - multi-word keywords must appear as whole words, in order;
 *  - single words of 5+ letters also match as a prefix ("kepuc" → "kepucet"), shorter ones must match exactly;
 *  - a keyword starting with "@" only counts when the category's parent also matched somewhere in the path
 *    (e.g. kids-clothing has "@veshje": "Fëmijë > Veshje" → kids clothing, but plain "Veshje" → fashion).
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
  contextual: boolean;
}

interface Prepared {
  def: CategoryDef;
  patterns: Pattern[];
}

function toPatterns(def: CategoryDef): Pattern[] {
  const raw = [...def.keywords, ...def.nameSq.split("&"), ...def.nameEn.split("&")];
  const seen = new Set<string>();
  const out: Pattern[] = [];
  for (const kw of raw) {
    const contextual = kw.trim().startsWith("@");
    const norm = normalizeText(kw.replace(/^@/, ""));
    if (!norm || seen.has(norm + contextual)) continue;
    seen.add(norm + contextual);
    out.push({ words: norm.split(" "), contextual });
  }
  return out;
}

function wordMatches(word: string, kw: string): boolean {
  return word === kw || (kw.length >= 5 && word.startsWith(kw));
}

/**
 * Strength of the best matching pattern in `words` (0 = no match): the keyword length, reduced when the
 * match comes after "për"/"for" (Albanian puts the main noun first: "Parfume për meshkuj").
 */
function matchLength(words: string[], patterns: Pattern[], allowContextual: boolean): number {
  const qualifierAt = words.findIndex((w) => w === "per" || w === "for" || w === "me" || w === "with");
  let best = 0;
  for (const p of patterns) {
    if (p.contextual && !allowContextual) continue;
    const n = p.words.length;
    for (let i = 0; i + n <= words.length; i++) {
      let ok = true;
      for (let j = 0; j < n; j++) {
        if (!wordMatches(words[i + j], p.words[j])) {
          ok = false;
          break;
        }
      }
      if (ok) {
        const len = p.words.join(" ").length;
        best = Math.max(best, qualifierAt >= 0 && i > qualifierAt ? len * 0.5 : len + 100);
        break;
      }
    }
  }
  return best;
}

export interface CategoryMatch {
  categoryId: number;
  score: number;
}

export function createCategorizer(defs: CategoryDef[]) {
  const prepared: Prepared[] = defs.map((def) => ({ def, patterns: toPatterns(def) }));

  /** Match a category path. Segments separated by ">" or "/" ; the last segment weighs most. */
  function matchPath(path: string): CategoryMatch | null {
    const segments = path
      .split(/\s*(?:>|\/|»|›|\|)\s*/)
      .map((s) => normalizeText(s).split(" ").filter(Boolean))
      .filter((s) => s.length);
    if (!segments.length) return null;

    // First pass: which categories match any segment (non-contextual) — used for parent context.
    const matchedAnywhere = new Set<number>();
    for (const p of prepared) {
      if (segments.some((seg) => matchLength(seg, p.patterns, false) > 0)) matchedAnywhere.add(p.def.id);
    }

    let best: CategoryMatch | null = null;
    let bestLen = 0;
    for (const p of prepared) {
      const isSub = p.def.parentId != null;
      const parentMatched = isSub && matchedAnywhere.has(p.def.parentId!);
      let score = 0;
      let len = 0;
      segments.forEach((seg, idx) => {
        const l = matchLength(seg, p.patterns, parentMatched);
        if (!l) return;
        const weight = idx === segments.length - 1 ? 1 : 0.6 ** (segments.length - 1 - idx);
        // Matches before a "për ..." qualifier are the head noun and weigh more.
        const s = weight * (isSub ? 1.2 : 1) * (l >= 100 ? 1 : 0.7);
        if (s > score) {
          score = s;
          len = l;
        }
      });
      if (!score) continue;
      if (parentMatched) score += 0.5;
      if (!best || score > best.score || (score === best.score && len > bestLen)) {
        best = { categoryId: p.def.id, score };
        bestLen = len;
      }
    }
    return best;
  }

  /** Low-confidence fallback from a product name: only subcategories, only keywords of 5+ letters. */
  function matchProductName(name: string): CategoryMatch | null {
    const words = normalizeText(name).split(" ").filter(Boolean);
    let best: CategoryMatch | null = null;
    for (const p of prepared) {
      if (p.def.parentId == null) continue;
      const l = matchLength(words, p.patterns.filter((x) => x.words.join(" ").length >= 5), false);
      if (l && (!best || l > best.score)) best = { categoryId: p.def.id, score: l };
    }
    return best;
  }

  return { matchPath, matchProductName };
}
