/** Text and price normalization shared by scraper, API and search. */

const DIACRITICS: Record<string, string> = { ë: "e", Ë: "E", ç: "c", Ç: "C" };

/** Lowercase, strip accents (ë→e, ç→c, é→e …), collapse whitespace. Used for search. */
export function normalizeText(input: string): string {
  return input
    .replace(/[ëËçÇ]/g, (c) => DIACRITICS[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Clean a product or shop name for display: decode stray entities, collapse spaces. */
export function cleanName(input: string): string {
  return decodeEntities(input).replace(/\s+/g, " ").trim().slice(0, 500);
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

/** Strip HTML tags and shorten, for short descriptions. */
export function stripHtml(input: string, max = 300): string {
  const text = decodeEntities(input.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

/** ASCII slug, used for shop and category URLs. */
export function slugify(input: string): string {
  return normalizeText(input).replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 100) || "item";
}

const CURRENCY_PATTERNS: [RegExp, string][] = [
  [/€|\beur\b|\beuro\b/i, "EUR"],
  [/ден|\bmkd\b|\bden\b/i, "MKD"],
  [/\$|\busd\b/i, "USD"],
  [/£|\bgbp\b/i, "GBP"],
  [/\blek[eë]?\b|\ball\b|\blek\b|\bl\b/i, "ALL"],
];

export function detectCurrency(text: string): string | null {
  for (const [re, cur] of CURRENCY_PATTERNS) if (re.test(text)) return cur;
  return null;
}

/**
 * Parse a human-written price such as "1.200 Lekë", "12,50 €", "ALL 1,200.00", "2.499,00 ден".
 * Returns null when no number is found.
 */
export function parsePrice(text: string | null | undefined, fallbackCurrency = "ALL"): { amount: number; currency: string } | null {
  if (!text) return null;
  const raw = decodeEntities(String(text)).replace(/ /g, " ");
  const currency = detectCurrency(raw) ?? fallbackCurrency;
  const match = raw.match(/\d[\d.,\s']*/);
  if (!match) return null;
  let num = match[0].replace(/[\s']/g, "").replace(/[.,]$/, "");
  const lastDot = num.lastIndexOf(".");
  const lastComma = num.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: the last one is the decimal separator.
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    num = num.split(thou).join("").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = num.split(sep);
    const tail = parts[parts.length - 1];
    if (parts.length > 2 || tail.length === 3) num = parts.join(""); // thousands separator
    else num = parts.join("."); // decimal separator
  }
  const amount = Number(num);
  if (!Number.isFinite(amount)) return null;
  return { amount: Math.round(amount * 100) / 100, currency };
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].toLowerCase();
  }
}

/** Normalize a search query for statistics: same folding as product names, max 100 chars. */
export function normalizeQuery(input: string | null | undefined): string {
  if (!input) return "";
  return normalizeText(input).replace(/\s+/g, " ").slice(0, 100).trim();
}
