/**
 * "Did you mean …" for the product search, without AI: the words of all product names are the
 * dictionary. Used by src/lib/suggest.ts, which checks every proposal against the products.
 */
import { normalizeText } from "./normalize";

/** Words people type around what they look for, and that no product name needs to contain. */
const FILLER = new Set(
  ("dua doja kerkoj kerkojme po ku gjej gjeje gjendet blej bleje blerje ta te ti nje ndonje dicka diqka ndonje gjera gje qe eshte jane ka si cfare cilat cili cila me i e u ne nga per dhe ose a lire lira liret mire miri mira " +
    "shitje online internet shqiperi shqiperia kosove kosova tirane tirana prishtine cmim cmimi cmime cmimet " +
    "i want need looking look find buy the a an for to of in on and or some something cheap best good where can price prices shop store online").split(" "),
);
/** Small words that belong to the word after them: "kufje me bluetooth", "çanta për femra". */
const LINKS = new Set(["me", "per", "pa", "i", "e", "te", "for", "with"]);
const NOT_REFINING = new Set(
  "dhe ose nga ne nje me per pa te and the for with from set cope cop pcs new model ngjyre ngjyra ngjyres size mase masa zeze zi bardhe kuqe blu black white red blue grey gray gri green pink silver gold roze jeshile kafe online shitje oferte zbritje original super mini max pro plus code kod kodi art ref intense eau numer kunder ear ram disa lloj produkt".split(" "),
);

/** Brands and words written the way they sound, too far from the real spelling to be found as a typo. */
const SOUNDS: Record<string, string> = {
  ifon: "iphone", ajfon: "iphone", aifon: "iphone", ajfoni: "iphone", iphon: "iphone", ajped: "ipad", aipad: "ipad", najk: "nike", naik: "nike", najki: "nike",
  huavei: "huawei", shaomi: "xiaomi", ksiaomi: "xiaomi", xhordan: "jordan", pllejstejshen: "playstation", plejstejshen: "playstation", plejstation: "playstation",
  lloptop: "laptop", bllututh: "bluetooth", blututh: "bluetooth", erpods: "airpods", ajrpods: "airpods", smartuoc: "smartwatch", sampon: "shampo",
};

export interface LexiconData {
  /** [word as searched, products it occurs in, the way shops write it if different] */
  words: [string, number, string?][];
}

/** Collects the words of product names. Feed it all products, then call `data()`. */
export class LexiconBuilder {
  private freq = new Map<string, number>();
  private accented = new Map<string, Map<string, number>>();

  add(name: string, normalized: string) {
    for (const w of new Set(normalized.split(" "))) if (isWord(w)) this.freq.set(w, (this.freq.get(w) ?? 0) + 1);
    if (!/[ëç]/i.test(name)) return;
    for (const w of new Set(name.toLowerCase().match(/\p{L}+/gu) ?? [])) {
      if (!/[ëç]/.test(w)) continue;
      const plain = normalizeText(w);
      let forms = this.accented.get(plain);
      if (!forms) this.accented.set(plain, (forms = new Map()));
      forms.set(w, (forms.get(w) ?? 0) + 1);
    }
  }

  data(max = 60_000): LexiconData {
    const words = [...this.freq]
      .filter(([, n]) => n >= 3)
      .sort((a, b) => b[1] - a[1])
      .slice(0, max)
      .map(([w, n]): [string, number, string?] => {
        const best = [...(this.accented.get(w) ?? [])].sort((a, b) => b[1] - a[1])[0];
        // Many shops leave out ë and ç, so a fair share is enough.
        return best && best[1] >= n * 0.2 ? [w, n, best[0]] : [w, n];
      });
    return { words };
  }
}

const isWord = (w: string) => w.length >= 3 && w.length <= 24 && !/\d/.test(w);

export class Lexicon {
  private sorted: string[];
  private freq = new Map<string, number>();
  private written = new Map<string, string>();
  private byLength = new Map<number, string[]>();

  constructor(data: LexiconData) {
    for (const [w, n, d] of data.words) {
      this.freq.set(w, n);
      if (d) this.written.set(w, d);
      const l = this.byLength.get(w.length);
      if (l) l.push(w);
      else this.byLength.set(w.length, [w]);
    }
    this.sorted = [...this.freq.keys()].sort((a, b) => (a < b ? -1 : 1));
  }

  get size() {
    return this.freq.size;
  }

  count(w: string) {
    return this.freq.get(w) ?? 0;
  }

  /** Products with a word that starts with `w`: this is how the search matches. */
  prefixCount(w: string): number {
    let lo = 0;
    let hi = this.sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.sorted[mid] < w) lo = mid + 1;
      else hi = mid;
    }
    let n = 0;
    for (let i = lo; i < this.sorted.length && this.sorted[i].startsWith(w); i++) n += this.freq.get(this.sorted[i])!;
    return n;
  }

  /** The word the way shops write it: "canta" → "çanta". */
  write(w: string) {
    return this.written.get(w) ?? w;
  }

  /** The likeliest words behind a mistyped one, best first. */
  nearest(w: string, limit = 3): { word: string; score: number; cost: number }[] {
    const max = w.length <= 3 ? 1 : w.length <= 5 ? 1.3 : w.length <= 8 ? 2 : 2.5;
    const found: { word: string; score: number; cost: number }[] = [];
    for (let len = Math.max(3, w.length - 2); len <= w.length + 2; len++) {
      for (const c of this.byLength.get(len) ?? []) {
        if (c === w) continue;
        const cost = typoCost(w, c, max);
        if (cost <= max) found.push({ word: c, cost, score: Math.log(this.count(c)) - 3.2 * cost });
      }
    }
    return found.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /** The most common other form of a known word: "canta" → "cante". */
  sibling(w: string): string | null {
    if (w.length < 5) return null;
    const root = w.slice(0, -1);
    let best: string | null = null;
    for (let len = root.length; len <= w.length + 1; len++)
      for (const c of this.byLength.get(len) ?? []) if (c !== w && c.startsWith(root) && this.count(c) >= 10 && this.count(c) > (best ? this.count(best) : 0)) best = c;
    return best;
  }

  /** "airfryer" → ["air", "fryer"], "iphone15" → ["iphone", "15"]. */
  split(w: string): string[] | null {
    const parts = w.match(/\d+|\D+/g) ?? [];
    if (parts.length === 2 && parts.every((p) => /^\d+$/.test(p) || this.count(p) >= 10)) return parts;
    let best: { parts: string[]; n: number } | null = null;
    for (let i = 3; i <= w.length - 3; i++) {
      const pair = [w.slice(0, i), w.slice(i)];
      const n = Math.min(this.count(pair[0]), this.count(pair[1]));
      if (n >= 10 && (!best || n > best.n)) best = { parts: pair, n };
    }
    return best?.parts ?? null;
  }
}

/** Letters that are easily mixed up in Albanian and English spelling, or sound alike. */
const ALIKE = new Set(["cq", "ck", "kq", "iy", "uy", "vw", "sz", "xz", "cs", "ij", "gj", "ae", "ou", "ei", "td", "pb", "mn"].flatMap((p) => [p, p[1] + p[0]]));

/** Edit distance with swapped neighbours, cheaper for lookalike and doubled letters. Infinity when over `max`. */
export function typoCost(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max / 0.6) return Infinity;
  const first = a[0] === b[0] ? 0 : a[0] === b[1] && a[1] === b[0] ? 0.2 : 0.7;
  if (first > max) return Infinity;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      const swap = same ? 0 : ALIKE.has(a[i - 1] + b[j - 1]) ? 0.7 : 1;
      const drop = i > 1 && a[i - 1] === a[i - 2] ? 0.6 : 1;
      const insert = j > 1 && b[j - 1] === b[j - 2] ? 0.6 : 1;
      let v = Math.min(prev[j - 1] + swap, prev[j] + drop, row[j - 1] + insert);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 0.8);
      row.push(v);
      least = Math.min(least, v);
    }
    if (least + first > max) return Infinity;
    before = prev;
    prev = row;
  }
  const cost = prev[b.length] + first;
  return cost <= max ? cost : Infinity;
}

export interface Proposal {
  /** What to search instead, as it is shown. */
  q: string;
  /** Higher is likelier. */
  score: number;
}

/** Below this many results a search may contain a typo; above it nobody is asked "did you mean". */
export const FEW_RESULTS = 10;

/**
 * Other ways to write a search that found nothing or little, likeliest first. They still have to be
 * tried: the words are real, but no product may have all of them.
 */
export function proposals(q: string, lex: Lexicon, total: number, limit = 8): Proposal[] {
  if (total > FEW_RESULTS) return [];
  const typed = normalizeText(q).split(" ").filter(Boolean).slice(0, 8);
  const none = total === 0;
  const content = typed.filter((w) => !FILLER.has(w));
  if (!content.length) return [];
  const words = none ? content : typed;

  // Each word with its alternatives; the first is the best.
  const options = words.map((w): { parts: string[]; score: number; fixed: boolean }[] => {
    const keep = { parts: [w], score: 0, fixed: false };
    if (w.length < 3 || /^\d+$/.test(w)) return [keep];
    const hits = lex.prefixCount(w);
    const sound = SOUNDS[w];
    if (sound && hits < 3) return [{ parts: [sound], score: 6, fixed: true }, keep];
    const split = hits <= FEW_RESULTS ? lex.split(w) : null;
    const out = split ? [{ parts: split, score: 3, fixed: true }] : [];
    if (/\d/.test(w)) return out.length ? out : [keep];
    if (none ? hits < 3 : hits <= FEW_RESULTS) {
      for (const n of lex.nearest(w)) {
        // A word that does find something is only doubted when a far more common one is very close.
        if (hits > 0 && (n.cost > 1 || lex.count(n.word) < 20 * hits)) continue;
        out.push({ parts: [n.word], score: n.score, fixed: true });
      }
    }
    if (!out.length || hits > 0) out.push(keep);
    // Real words that no product has together: another form may be the one shops use.
    const form = none && words.length > 1 && hits > FEW_RESULTS ? lex.sibling(w) : null;
    if (form) out.push({ parts: [form], score: -2, fixed: true });
    return out;
  });

  const all = new Map<string, Proposal>();
  const own = typed.join(" ");
  const add = (tokens: { w: string; fixed: boolean }[], score: number) => {
    if (!tokens.length) return;
    const key = tokens.map((t) => t.w).join(" ");
    if (key === own || all.has(key)) return;
    all.set(key, { q: tokens.map((t) => (t.fixed ? lex.write(t.w) : t.w)).join(" "), score });
  };
  const tokens = (choice: number[]) => choice.flatMap((k, i) => options[i][k].parts.map((w) => ({ w, fixed: options[i][k].fixed || lex.count(w) > 0 })));
  const scoreOf = (choice: number[]) => choice.reduce((s, k, i) => s + options[i][k].score, 0);

  // The best reading, then the same with one word read differently.
  const best = options.map(() => 0);
  add(tokens(best), scoreOf(best));
  options.forEach((o, i) => {
    for (let k = 1; k < o.length; k++) {
      const c = best.map((x, j) => (j === i ? k : x));
      add(tokens(c), scoreOf(c));
    }
  });

  // Two words that belong together: "play station" → "playstation".
  for (let i = 0; i + 1 < words.length; i++) {
    const joined = words[i] + words[i + 1];
    if (lex.count(joined) >= 10) add([...words.slice(0, i), joined, ...words.slice(i + 2)].map((w) => ({ w, fixed: true })), 2.5);
  }

  // Nothing has all the words: leave one out, or what cannot be read at all. What comes first matters most.
  if (none) {
    const read = tokens(best);
    // Two-letter words ("tv") are not in the dictionary, but the search finds them.
    const readable = read.filter((t) => t.w.length < 3 || /^\d+$/.test(t.w) || lex.prefixCount(t.w) > 0);
    const isNumber = (list: typeof read) => list.every((t) => /^\d+$/.test(t.w));
    if (readable.length < read.length && !isNumber(readable)) add(readable, -8);
    for (let i = readable.length - 1; i >= 0 && readable.length > 1; i--) {
      const rest = readable.filter((_, j) => j !== i);
      if (!isNumber(rest)) add(rest, -10 - (readable.length - 1 - i) - (i === 0 ? 3 : 0));
    }
    if (readable.length > 3) add(readable.slice(0, 2), -16);
    if (readable.length > 2 && !isNumber(readable.slice(0, 1))) add(readable.slice(0, 1), -18);
  }
  return [...all.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Drops readings that only differ in the ending: "telefon" and "telefoni". */
export function distinct(list: string[]): string[] {
  const out: string[] = [];
  const same = (a: string, b: string) => {
    const x = normalizeText(a).split(" ");
    const y = normalizeText(b).split(" ");
    return x.length === y.length && x.every((w, i) => w.slice(0, Math.max(4, w.length - 2)) === y[i].slice(0, Math.max(4, w.length - 2)));
  };
  for (const q of list) if (!out.some((o) => same(o, q))) out.push(q);
  return out;
}

/** Whether a search is so general that narrower ones help: one or two words and a lot of products. */
export function isVague(q: string, total: number): boolean {
  const words = normalizeText(q).split(" ").filter((w) => w && !FILLER.has(w));
  return total >= 60 && words.length >= 1 && words.length <= 2 && words.every((w) => w.length >= 3 && !/\d/.test(w));
}

/**
 * Narrower searches for a general one, from what the found products are called:
 * "kufje" → "kufje bluetooth", "kufje gaming", "kufje për fëmijë".
 */
export function narrower(q: string, found: { name: string; shopId: number }[], lex: Lexicon, limit = 6): string[] {
  const words = normalizeText(q).split(" ").filter((w) => w && !FILLER.has(w));
  const last = words[words.length - 1];
  if (!last) return [];
  const seen = new Map<string, { n: number; shops: Set<number>; before: boolean; key: string }>();
  for (const p of found) {
    const tokens = normalizeText(p.name).split(" ");
    const at = tokens.findIndex((t) => t.startsWith(last));
    if (at < 0) continue;
    const usable = (t: string | undefined) => t !== undefined && isWord(t) && !NOT_REFINING.has(t) && !words.some((w) => t.startsWith(w) || w.startsWith(t));
    const phrases: { text: string; key: string; before: boolean }[] = [];
    const next = tokens[at + 1];
    if (LINKS.has(next) && usable(tokens[at + 2])) phrases.push({ text: `${next} ${tokens[at + 2]}`, key: tokens[at + 2], before: false });
    else if (usable(next)) phrases.push({ text: next, key: next, before: false });
    // English puts it first: "wireless headphones".
    if (usable(tokens[at - 1])) phrases.push({ text: tokens[at - 1], key: tokens[at - 1], before: true });
    for (const { text, key, before } of phrases) {
      const id = `${before ? "<" : ">"}${text}`;
      const e = seen.get(id) ?? { n: 0, shops: new Set(), before, key };
      e.n++;
      e.shops.add(p.shopId);
      seen.set(id, e);
    }
  }
  const base = words.map((w) => lex.write(w)).join(" ");
  const out: string[] = [];
  const keys: string[] = [];
  const least = Math.max(3, found.length * 0.008);
  for (const [id, e] of [...seen].sort((a, b) => b[1].n * Math.sqrt(b[1].shops.size) - a[1].n * Math.sqrt(a[1].shops.size))) {
    // One shop's own series is not a kind of product; singular and plural are one.
    if (e.n < least || e.shops.size < 2 || keys.some((k) => k.slice(0, 5) === e.key.slice(0, 5))) continue;
    keys.push(e.key);
    const text = id.slice(1).split(" ").map((w) => (w === "per" ? "për" : w === "te" ? "të" : lex.write(w))).join(" ");
    out.push(e.before ? `${text} ${base}` : `${base} ${text}`);
    if (out.length === limit) break;
  }
  return out;
}

/** Below this many narrower searches, those for another form of the word are looked at too. */
export const FEW_NARROWER = 3;

/**
 * A general search with its last word in the form shops use more: "çanta" → "çantë".
 * Null when there is none.
 */
export function otherForm(q: string, lex: Lexicon): string | null {
  const words = normalizeText(q).split(" ").filter((w) => w && !FILLER.has(w));
  const last = words.pop();
  const form = last ? lex.sibling(last) : null;
  return form ? [...words, form].map((w) => lex.write(w)).join(" ") : null;
}
