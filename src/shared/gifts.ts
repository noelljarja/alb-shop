/**
 * The gift helper's understanding: turns "dhuratë për mamin, i pëlqen kuzhina, deri 3000 lekë" into a
 * request (who, age, interests, occasion, budget) and ranks the gift ideas for it. Plain word lists, no
 * AI: it runs on the website in a millisecond. The products come from the database (src/lib/gifts.ts).
 */
import { normalizeText } from "./normalize";
import { GIFT_IDEAS } from "./gift-ideas";
import { FILLER, INTERESTS, OCCASIONS, RECIPIENTS, type GiftGroup, type Recipient, type Tag } from "./gift-words";

export type Locale = "sq" | "en";

export interface GiftRequest {
  recipient?: string;
  gender?: "f" | "m";
  /** The age the visitor gave, in years. */
  age?: [number, number];
  interests: string[];
  occasion?: string;
  /** In Lek. */
  min?: number;
  max?: number;
}

export interface Idea {
  id: string;
  sq: string;
  en: string;
  searches: string[];
  categories: string[];
  gender: "f" | "m" | null;
  ages: [number, number];
  interests: string[];
  occasions: string[];
  groups: string[];
  weight: number;
}

/** What the daily learning step added (settings key "giftLearned"). */
export interface Learned {
  words: { word: string; kind: "recipient" | "interest" | "occasion" | "filler"; tag: string; at?: string }[];
  ideas: (Idea & { at?: string })[];
  /** idea id → adjustment from the visitors' ratings, -2 to 2. */
  weights: Record<string, number>;
}
export const NOTHING_LEARNED: Learned = { words: [], ideas: [], weights: {} };

export function parseIdea(line: string): Idea {
  const f = line.split("|").map((s) => s.trim());
  const list = (s: string | undefined, sep = ",") => (s ?? "").split(sep).map((x) => x.trim()).filter(Boolean);
  const [lo, hi] = (f[6] || "0-99").split("-").map(Number);
  return {
    id: f[0], sq: f[1], en: f[2], searches: list(f[3], ";"), categories: list(f[4]),
    gender: f[5] === "f" || f[5] === "m" ? f[5] : null, ages: [lo, hi],
    interests: list(f[7]), occasions: list(f[8]), groups: list(f[9]), weight: Number(f[10] ?? 0),
  };
}

export const IDEAS: Idea[] = GIFT_IDEAS.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map(parseIdea);

// ---------- understanding a message ----------

type Kind = "recipient" | "interest" | "occasion" | "filler";
interface Entry { tokens: string[]; prefix: boolean; kind: Kind; tag: string }

export interface Vocabulary { byFirst: Map<string, Entry[]>; prefixes: Entry[] }

export function buildVocabulary(learned: Learned = NOTHING_LEARNED): Vocabulary {
  const entries: Entry[] = [];
  const add = (word: string, kind: Kind, tag: string) => {
    const tokens = word.replace(/\*/g, "").trim().split(/\s+/).filter(Boolean);
    if (tokens.length) entries.push({ tokens, prefix: word.trim().endsWith("*"), kind, tag });
  };
  const all = (tags: { id: string; words: string[] }[], kind: Kind) => tags.forEach((t) => t.words.forEach((w) => add(w, kind, t.id)));
  all(RECIPIENTS, "recipient");
  all(OCCASIONS, "occasion");
  all(INTERESTS, "interest");
  for (const w of learned.words) add(w.word, w.kind, w.tag);
  // Longer phrases first, exact words before beginnings, longer beginnings before shorter ones.
  entries.sort((a, b) => b.tokens.length - a.tokens.length || Number(a.prefix) - Number(b.prefix) || b.tokens.join("").length - a.tokens.join("").length);
  const byFirst = new Map<string, Entry[]>();
  const prefixes: Entry[] = [];
  for (const e of entries) {
    if (e.tokens.length === 1 && e.prefix) prefixes.push(e);
    else byFirst.set(e.tokens[0], [...(byFirst.get(e.tokens[0]) ?? []), e]);
  }
  return { byFirst, prefixes };
}

export interface Parsed {
  recipients: string[];
  interests: string[];
  occasion?: string;
  age?: [number, number];
  min?: number;
  max?: number;
  intent?: "cheaper" | "pricier" | "more" | "restart";
  /** Words that may matter but that the lists do not know. */
  unknown: string[];
  /** Nothing useful in it, for instance a greeting. */
  empty: boolean;
}

const has = (id: string, list: { id: string }[]) => list.some((x) => x.id === id);

/** Amounts of money: "deri 3000 leke", "2000-5000", "30 euro", "5 mije", "3.000 L". */
function readBudget(raw: string, eur: number): { min?: number; max?: number; rest: string } {
  let min: number | undefined;
  let max: number | undefined;
  const NUM = String.raw`(\d{1,3}(?:[.,\s]\d{3})+|\d+)`;
  const UNIT = String.raw`\s*(mije|mij|k\b)?\s*(euro\w*|eur\b|€|lek\w*|all\b|l\b)?(\s*(?:te|t)\s+vjet\w+)?`;
  const value = (n: string, thousand: string | undefined, unit: string | undefined, old: string | undefined) => {
    let v = Number(n.replace(/[.,\s]/g, ""));
    if (thousand) v *= 1000;
    if (old) v /= 10; // "lekë të vjetra": ten old lek are one new lek
    if (unit && /^(eur|€)/.test(unit)) v = Math.ceil((v * eur) / 100) * 100;
    return Math.round(v);
  };
  const isMoney = (v: number, unit: string | undefined, thousand: string | undefined, hinted: boolean) => !!unit || !!thousand || v >= 300 || hinted;
  let rest = raw;
  // "nga 2000 deri 5000", "2000-5000 leke"
  const range = new RegExp(String.raw`(?:nga|midis|between|from)?\s*${NUM}${UNIT}\s*(?:-|–|deri(?: ne| tek?| te)?|dhe|to|and|ose)\s*${NUM}${UNIT}(?!\s*(?:vjec|vjet|vite|muaj|year))`, "u");
  const r = range.exec(rest);
  if (r) {
    const unit = r[7] ?? r[3];
    const thousand = r[6];
    const a = value(r[1], r[2] ?? (Number(r[1]) < 100 ? thousand : undefined), r[3] ?? unit, r[4] ?? r[8]);
    const b = value(r[5], thousand, unit, r[8]);
    if (isMoney(b, unit, thousand, false) && b > a) {
      min = a;
      max = b;
      rest = rest.replace(r[0], " ");
      return { min, max, rest };
    }
  }
  const one = new RegExp(String.raw`(?:(deri(?: ne| tek?| te)?|nen|maksimumi?|maks|max|jo me shume se|under|up to|below|less than|at most)|(mbi|minimumi?|min|over|above|at least|more than|nga)|(rreth|afersisht|perafersisht|about|around|~))?\s*(€)?\s*${NUM}${UNIT}(?!\s*(?:-\s*)?(?:vjec|vjet|vite|muaj|year|month|y\b|mars|shkurt))`, "gu");
  for (const m of rest.matchAll(one)) {
    const [, upTo, over, near, sign, n, thousand, unitText, old] = m;
    const unit = sign ?? unitText;
    let v = value(n, thousand, unit, old);
    if (!isMoney(v, unit, thousand, !!(upTo || over || near))) continue;
    // "deri 50" without a unit is a small amount of euros, not of Lek.
    if (!unit && !thousand && v < 300) v = Math.ceil((v * eur) / 100) * 100;
    if (over) min = v;
    else if (near) {
      min = Math.round(v * 0.6);
      max = Math.round(v * 1.25);
    } else max = v;
    rest = rest.replace(m[0], " ");
  }
  if (min != null && max != null && min >= max) min = undefined;
  return { min, max, rest };
}

function readAge(raw: string): { age?: [number, number]; rest: string } {
  const range = /(\d{1,2})\s*(?:-|–|deri|to)\s*(\d{1,2})\s*(?:-\s*)?(?:vjec\w*|vjet\w*|vite\w*|year\w*|y\b)/u.exec(raw);
  if (range) return { age: [Number(range[1]), Math.max(Number(range[1]), Number(range[2]))], rest: raw.replace(range[0], " ") };
  const months = /(\d{1,2})\s*(?:-\s*)?(?:muaj\w*|month\w*)/u.exec(raw);
  if (months) {
    const y = Math.floor(Number(months[1]) / 12);
    return { age: [y, y], rest: raw.replace(months[0], " ") };
  }
  const years = /(\d{1,2})\s*(?:-\s*)?(?:vjec\w*|vjet\w*|vite\w*|year\w*|yo\b|y\b)(?:\s*-?\s*old)?/u.exec(raw) ?? /(?:mosha|moshes|moshen|age|aged|turning)\s*(\d{1,2})/u.exec(raw);
  if (years) return { age: [Number(years[1]), Number(years[1])], rest: raw.replace(years[0], " ") };
  return { rest: raw };
}

const INTENTS: [RegExp, NonNullable<Parsed["intent"]>][] = [
  [/\b(nga fillimi|fillo perseri|fillojme perseri|pastro|start over|restart|reset)\b/, "restart"],
  [/\b(me lire?|me lira|me te lira|me te lire|me pak te shtrenjta|cheaper|less expensive|shume shtrenjte|shume e shtrenjte|too expensive)\b/, "cheaper"],
  [/\b(me shtrenjte?|me te shtrenjta|me te mira|more expensive|pricier|better quality)\b/, "pricier"],
  [/\b(ide te tjera|te tjera|tjera|dicka tjeter|me shume ide|other ideas|more ideas|something else|others|show more)\b/, "more"],
];

/**
 * @param eur Lek for one euro
 * @param lastAsked what the helper asked last: a bare "8" then answers a question about the age
 */
export function parseMessage(message: string, vocab: Vocabulary, eur = 100, lastAsked?: string): Parsed {
  // normalizeText drops the signs a budget needs, so numbers are read from a lighter version.
  const light = message.toLowerCase().replace(/ë/g, "e").replace(/ç/g, "c").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const bareAge = lastAsked === "age" ? /^\D{0,12}(\d{1,2})\D{0,3}$/.exec(light) : null;
  const a = bareAge ? { age: [Number(bareAge[1]), Number(bareAge[1])] as [number, number], rest: "" } : readAge(light);
  const b = readBudget(a.rest, eur);
  let text = normalizeText(b.rest);
  const out: Parsed = { recipients: [], interests: [], age: a.age, min: b.min, max: b.max, unknown: [], empty: false };
  for (const [re, intent] of INTENTS) {
    const m = re.exec(text);
    if (!m) continue;
    out.intent = intent;
    text = text.replace(m[0], " ");
    break;
  }
  const tokens = text.split(/\s+/).filter(Boolean);
  const unlike = new Set<number>();
  tokens.forEach((t, i) => {
    // "nuk i pëlqen futbolli", "doesn't like football": the next word is not an interest.
    if (/^(nuk|jo|pervec|not|doesn|without|except|pa)$/.test(t)) for (let k = 1; k <= 4; k++) unlike.add(i + k);
    if (/^(por|dhe|but|and)$/.test(t)) for (let k = 1; k <= 4; k++) unlike.delete(i + k);
  });
  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i];
    let hit: Entry | undefined = (vocab.byFirst.get(t) ?? []).find((e) =>
      e.tokens.every((w, k) => (e.prefix && k === e.tokens.length - 1 ? tokens[i + k]?.startsWith(w) : tokens[i + k] === w)),
    );
    if (!hit && !FILLER.has(t)) hit = vocab.prefixes.find((e) => t.startsWith(e.tokens[0]));
    if (hit) {
      if (hit.kind === "recipient") out.recipients.push(hit.tag);
      else if (hit.kind === "occasion") out.occasion ??= hit.tag;
      else if (hit.kind === "interest" && !unlike.has(i) && !out.interests.includes(hit.tag)) out.interests.push(hit.tag);
      i += hit.tokens.length;
      continue;
    }
    if (!FILLER.has(t) && t.length >= 3 && !/\d/.test(t) && !out.unknown.includes(t)) out.unknown.push(t);
    i++;
  }
  out.empty = !out.recipients.length && !out.interests.length && !out.occasion && !out.age && out.min == null && out.max == null && !out.intent && !out.unknown.length;
  return out;
}

export const recipientOf = (id: string | undefined): Recipient | undefined => RECIPIENTS.find((r) => r.id === id);

/** Adds a new message to what is already known. A different person starts over, but keeps the budget. */
export function mergeRequest(prev: GiftRequest | undefined, p: Parsed, shownPrice?: number): GiftRequest {
  if (p.intent === "restart") prev = undefined;
  const next: GiftRequest = { ...(prev ?? { interests: [] }), interests: [...(prev?.interests ?? [])] };
  // Several people in one message ("për mamin e shoqes"): the first one gets the gift; but a specific
  // one wins over "woman", "child" and other general words.
  const general = new Set(["woman", "man", "child", "friend"]);
  const who = p.recipients.find((r) => !general.has(r)) ?? p.recipients[0];
  if (who) {
    if (prev?.recipient && prev.recipient !== who) {
      const refines = general.has(who) || general.has(prev.recipient);
      if (!refines) Object.assign(next, { interests: [], age: undefined, occasion: undefined, gender: undefined });
    }
    if (!(prev?.recipient && general.has(who) && !general.has(prev.recipient))) next.recipient = who;
    const g = recipientOf(who)?.gender ?? p.recipients.map((r) => recipientOf(r)?.gender).find(Boolean);
    if (g) next.gender = g;
    else if (prev?.recipient !== who) next.gender = undefined;
  }
  for (const i of p.interests) if (!next.interests.includes(i)) next.interests.push(i);
  next.interests = next.interests.slice(-8);
  if (p.occasion) next.occasion = p.occasion;
  if (p.age) next.age = p.age;
  // "Dhuratë për lindje djali": the boy was just born.
  if (next.occasion === "babybirth" && !next.age && (!next.recipient || ["boy", "girl", "child"].includes(next.recipient))) next.recipient = "baby";
  if (p.min != null || p.max != null) {
    next.min = p.min;
    next.max = p.max;
  } else if (p.intent === "cheaper" && (next.max ?? shownPrice)) {
    next.max = Math.max(200, Math.round(((shownPrice && next.max ? Math.min(shownPrice, next.max) : (next.max ?? shownPrice))! * 0.7) / 100) * 100);
    next.min = undefined;
  } else if (p.intent === "pricier" && (shownPrice ?? next.max)) {
    next.min = Math.round((shownPrice ?? next.max!) / 100) * 100;
    next.max = next.min * 3;
  }
  return next;
}

/** Whether children's versions of an idea fit: it is an idea for children, and the person may be one. */
export function childrenToo(idea: Pick<Idea, "ages">, r: GiftRequest): boolean {
  const ages = agesOf(r);
  return idea.ages[0] < 10 && (!ages || ages[0] < 13);
}

/** The ages to look for: what the visitor said, else what is usual for that person. */
export function agesOf(r: GiftRequest): [number, number] | undefined {
  if (r.age) return r.age;
  if (r.recipient) return recipientOf(r.recipient)?.ages;
  return r.occasion === "babybirth" ? [0, 1] : undefined;
}

function groupsOf(r: GiftRequest): Set<GiftGroup> {
  const groups = new Set<GiftGroup>(recipientOf(r.recipient)?.groups ?? []);
  const age = r.age?.[1];
  // "Vajza" is a daughter of 6 or of 25: the age decides.
  if (age != null) {
    if (age <= 1) groups.add("baby");
    if (age >= 2 && age <= 12) groups.add("kid");
    if (age > 12) {
      if (groups.delete("kid")) groups.add("family");
      if (age < 18) groups.add("teen");
    }
    if (age > 1) groups.delete("baby");
  }
  if (!r.recipient && r.occasion === "babybirth") groups.add("baby");
  if (!r.recipient && (r.occasion === "wedding" || r.occasion === "housewarming")) groups.add("couple");
  return groups;
}

const ADULT_ONLY = new Set(["alcohol"]);

/** Ranks the ideas; those that do not fit the person (age, gender) are left out. */
export function rankIdeas(r: GiftRequest, learned: Learned = NOTHING_LEARNED): { idea: Idea; score: number; matched: number }[] {
  const ages = agesOf(r);
  const groups = groupsOf(r);
  const out: { idea: Idea; score: number; matched: number }[] = [];
  for (const idea of [...IDEAS, ...learned.ideas]) {
    if (idea.gender && r.gender && idea.gender !== r.gender) continue;
    if ([...groups].some((g) => idea.groups.includes(`!${g}`))) continue;
    if (ages) {
      if (r.age ? r.age[0] > idea.ages[1] || r.age[1] < idea.ages[0] : ages[0] > idea.ages[1] || ages[1] < idea.ages[0]) continue;
      // Usual ages that barely touch do not count: a sister is 14 to 45, a children's book is for up to 14.
      if (!r.age && Math.min(ages[1], idea.ages[1]) - Math.max(ages[0], idea.ages[0]) + 1 < (ages[1] - ages[0] + 1) * 0.15) continue;
      if (idea.categories.some((c) => ADULT_ONLY.has(c)) && ages[0] < 18) continue;
    } else if (idea.ages[1] <= 18 && !idea.interests.some((i) => r.interests.includes(i))) continue; // children's things only when asked
    const matched = idea.interests.filter((i) => r.interests.includes(i)).length;
    let score = idea.weight + (learned.weights[idea.id] ?? 0) + matched * 5;
    if (r.interests.length && idea.interests[0] && r.interests.includes(idea.interests[0])) score += 1.5; // its main theme
    if (r.occasion) score += idea.occasions.includes(r.occasion) ? 2.5 : 0;
    const suits = idea.groups.filter((g) => groups.has(g as GiftGroup)).length;
    score += suits ? 2 : 0;
    if (groups.has("teen") && idea.ages[1] <= 50 && idea.ages[0] >= 10) score += 1;
    if (idea.gender) score += idea.gender === r.gender ? 1 : -1.5; // unknown gender: rather something for anyone
    if (ages) {
      // How much of the person's age range the idea covers, and whether it is made for that age.
      const overlap = Math.min(ages[1], idea.ages[1]) - Math.max(ages[0], idea.ages[0]) + 1;
      score += (overlap / (ages[1] - ages[0] + 1)) * 1.5;
      if (ages[1] <= 12 && idea.ages[1] <= 14) score += 2;
    }
    out.push({ idea, score, matched });
  }
  return out.sort((a, b) => b.score - a.score || a.idea.id.localeCompare(b.idea.id));
}

// ---------- searching products ----------

/** One idea's searches as a MySQL boolean full-text query: any alternative, minus the excluded words. */
export function booleanQuery(searches: string[]): string {
  const { any, not } = splitSearches(searches);
  const groups = any
    .map((words) => words.filter((w) => w.length >= 3).map((w) => `+${w}*`))
    .filter((g) => g.length)
    .map((g) => `(${g.join(" ")})`);
  if (!groups.length) return "";
  return [...new Set(groups), ...not.filter((w) => w.length >= 3).map((w) => `-${w}*`)].join(" ");
}

export function splitSearches(searches: string[]): { any: string[][]; not: string[] } {
  const any: string[][] = [];
  const not = new Set<string>();
  for (const s of searches) {
    const words = s.split(/\s+/).filter(Boolean);
    for (const w of words) if (w.startsWith("-")) not.add(normalizeText(w));
    const wanted = words.filter((w) => !w.startsWith("-")).flatMap((w) => normalizeText(w).split(" ")).filter(Boolean);
    if (wanted.length) any.push(wanted);
  }
  return { any, not: [...not] };
}

/** Things no one wants to unwrap, whatever the idea: parts, refills, intimate products. */
const NEVER = /\b(pjese|pjesa|rezerv\w*|kembimi|refill|mbushje per|adapter per|seks\w*|sexual\w*|sex|vibrator\w*|dildo\w*|klitor\w*|clitoral|lubrifik\w*|prezervativ\w*|condom\w*|kateter\w*|pelena per te rritur|vinylux|shellac|cakmak\w*|duhan\w*|cigar\w*|vape\w*)\b/;
/** Made for children or babies. */
const FOR_CHILDREN = /\b(femij\w*|kids?|children\w*|beb\w*|baby|foshnj\w*|toddler\w*|junior|matern\w*|dhembezim\w*|0m)\b/;
/** A name that starts with one of these is an accessory to the thing, unless the idea asks for it. */
const ACCESSORY = /^(mbajtes\w*|kellef\w*|kapak\w*|kabll\w*|kabell\w*|cable|kapes\w*|stativ\w*|furc\w*|raft\w*|karikues\w*|baterie|bateri|sticker\w*|replacement|organizues\w*|case|charger|cover|holder|pastrues\w*|shtroj\w*|laps\w*|stylus|krah\w*)\b/;

/**
 * How well a product name fits an idea, or -1 when it does not. The name must hold all words of one
 * alternative; the earlier they come the better, since Albanian names start with what the thing is.
 * @param childrenToo false keeps children's versions out (a children's smartwatch for a husband)
 */
export function nameFit(nameNormalized: string, searches: string[], childrenToo = true): number {
  if (NEVER.test(nameNormalized) || (!childrenToo && FOR_CHILDREN.test(nameNormalized))) return -1;
  const { any, not } = splitSearches(searches);
  const words = nameNormalized.split(" ");
  if (ACCESSORY.test(nameNormalized) && !any.some((a) => a.some((w) => words[0].startsWith(w)))) return -1;
  if (not.some((n) => words.some((w) => w.startsWith(n)))) return -1;
  let best = -1;
  any.forEach((wanted, k) => {
    const at = wanted.map((w) => words.findIndex((x) => x.startsWith(w)));
    if (at.some((x) => x < 0)) return;
    best = Math.max(best, 1 - Math.min(Math.min(...at), 8) / 10 + (k === 0 ? 0.15 : 0));
  });
  // Shops in North Macedonia: most visitors cannot read these names, so they come last.
  return best >= 0 && /[\u0400-\u04ff]/.test(nameNormalized) ? Math.max(0, best - 0.4) : best;
}

/** An unknown word without its Albanian ending, for searching product names: "barcelones" → "barcelon". */
export const stem = (w: string) => {
  const s = w.replace(/(?:ve|es|en|in|it|un|ut|se|te|a|e|i|u)$/, "");
  return s.length >= 5 ? s : w;
};

// ---------- answers ----------

const name = (list: (Tag | Recipient)[], id: string | undefined, l: Locale) => list.find((x) => x.id === id)?.[l];
const lek = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** What was understood, as short labels: ["mamin", "gatimi", "deri 3.000 lekë"]. */
export function describe(r: GiftRequest, l: Locale): string[] {
  const out: string[] = [];
  const sq = l === "sq";
  const who = name(RECIPIENTS, r.recipient, l);
  if (who) out.push(sq ? `Për ${who}` : `For ${who}`);
  if (r.age) out.push(r.age[0] === r.age[1] ? (sq ? `${r.age[0]} vjeç` : `age ${r.age[0]}`) : sq ? `${r.age[0]}–${r.age[1]} vjeç` : `age ${r.age[0]}–${r.age[1]}`);
  const occasion = name(OCCASIONS, r.occasion, l);
  if (occasion) out.push(occasion[0].toUpperCase() + occasion.slice(1));
  for (const i of r.interests) {
    const label = name(INTERESTS, i, l);
    if (label) out.push(label[0].toUpperCase() + label.slice(1));
  }
  const unit = sq ? "lekë" : "Lek";
  if (r.min != null && r.max != null) out.push(`${lek(r.min)}–${lek(r.max)} ${unit}`);
  else if (r.max != null) out.push(sq ? `Deri ${lek(r.max)} ${unit}` : `Up to ${lek(r.max)} ${unit}`);
  else if (r.min != null) out.push(sq ? `Mbi ${lek(r.min)} ${unit}` : `Over ${lek(r.min)} ${unit}`);
  return out;
}

export type Asked = "recipient" | "age" | "interests" | "budget";
export interface Question { id: Asked; options: { label: string; text: string }[] }

/** The next thing worth asking, with buttons; the text of a button is sent as if typed. */
export function nextQuestion(r: GiftRequest, l: Locale): Question | null {
  const sq = l === "sq";
  const opts = (list: [string, string][]) => list.map(([a, b]) => (sq ? a : b)).map((x) => ({ label: x, text: x }));
  if (!r.recipient && !r.age && !r.gender)
    return { id: "recipient", options: opts([["Mamin", "Mum"], ["Babin", "Dad"], ["Të dashurën", "Girlfriend"], ["Të dashurin", "Boyfriend"], ["Një shoqe", "A friend (her)"], ["Një shok", "A friend (him)"], ["Fëmijë", "A child"], ["Bebe", "A baby"], ["Koleg", "A colleague"]].map((x) => x as [string, string])) };
  const kid = ["girl", "boy", "child"].includes(r.recipient ?? "");
  if (kid && !r.age)
    return { id: "age", options: opts([["2 vjeç", "2 years"], ["4 vjeç", "4 years"], ["6 vjeç", "6 years"], ["8 vjeç", "8 years"], ["10 vjeç", "10 years"], ["13 vjeç", "13 years"], ["20 vjeç", "20 years"]]) };
  const age = agesOf(r);
  if (!r.interests.length && !(age && age[1] <= 1)) {
    const list: [string, string][] =
      age && age[1] <= 12
        ? [["LEGO", "LEGO"], ["Kukulla", "Dolls"], ["Makina", "Cars"], ["Vizatim", "Drawing"], ["Libra", "Books"], ["Futboll", "Football"], ["Shkencë", "Science"], ["Biçikleta", "Bikes"]]
        : r.gender === "m"
          ? [["Teknologji", "Technology"], ["Futboll", "Football"], ["Makina", "Cars"], ["Palestër", "Gym"], ["Gatim", "Cooking"], ["Vegla pune", "Tools"], ["Gaming", "Gaming"], ["Lexim", "Reading"], ["Natyrë", "Outdoors"]]
          : r.gender === "f"
            ? [["Bukuri", "Beauty"], ["Bizhuteri", "Jewellery"], ["Gatim", "Cooking"], ["Modë", "Fashion"], ["Lexim", "Reading"], ["Dekorim shtëpie", "Home decor"], ["Kafe", "Coffee"], ["Lule", "Flowers"], ["Palestër", "Gym"]]
            : [["Gatim", "Cooking"], ["Teknologji", "Technology"], ["Lexim", "Reading"], ["Muzikë", "Music"], ["Kafe", "Coffee"], ["Sport", "Sport"], ["Udhëtime", "Travel"], ["Dekorim shtëpie", "Home decor"]];
    return { id: "interests", options: opts(list) };
  }
  if (r.max == null && r.min == null)
    return { id: "budget", options: opts([["Deri 1000 lekë", "Up to 1000 Lek"], ["Deri 3000 lekë", "Up to 3000 Lek"], ["Deri 5000 lekë", "Up to 5000 Lek"], ["Deri 10000 lekë", "Up to 10000 Lek"], ["Mbi 10000 lekë", "Over 10000 Lek"]]) };
  return null;
}

/**
 * Removes what could identify someone before a message is stored: links, email addresses, phone and
 * other long numbers, and names (capitalized words inside a sentence that the lists do not know).
 */
export function scrub(message: string, vocab: Vocabulary): string {
  const known = (w: string) => {
    const p = parseMessage(w, vocab);
    return !p.unknown.length;
  };
  return message
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/\S+@\S+/g, " ")
    .replace(/[+(]?\d(?:[\s().\/-]*\d){6,}/g, " ")
    .replace(/\p{Lu}[\p{L}'’-]+/gu, (w) => (known(w) ? w : "[…]"))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export const TAG_IDS = {
  recipient: RECIPIENTS.map((r) => r.id),
  interest: INTERESTS.map((r) => r.id),
  occasion: OCCASIONS.map((r) => r.id),
};
export const isTag = (kind: "recipient" | "interest" | "occasion", id: string) =>
  has(id, kind === "recipient" ? RECIPIENTS : kind === "interest" ? INTERESTS : OCCASIONS);
