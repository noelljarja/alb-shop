/** Heuristics: is a page in Albanian, and does the shop sell/ship to Albania? */

const SQ_STOPWORDS = [
  "dhe", "për", "per", "të", "te", "në", "ne", "një", "nje", "është", "eshte", "me", "nga", "që", "qe", "si",
  "por", "ose", "jo", "po", "kjo", "ky", "këtë", "kete", "shumë", "shume", "edhe", "tani", "çmimi", "cmimi",
  "shto", "shporta", "shportë", "blej", "porosit", "porosi", "produkte", "produkti", "kategori", "kategoritë",
  "kërko", "kerko", "llogaria", "dërgesa", "dergesa", "transport", "falas", "kontakt", "rreth", "nesh",
];
const SQ_SET = new Set(SQ_STOPWORDS);
const SQ_CHARS = /[ëç]/gi;

/** 0–100 score of how Albanian a text looks. */
export function albanianScore(text: string, htmlLang?: string | null): number {
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (words.length < 20) return htmlLang?.toLowerCase().startsWith("sq") ? 60 : 0;
  const sample = words.slice(0, 3000);
  const hits = sample.filter((w) => SQ_SET.has(w)).length;
  const ratio = hits / sample.length; // Albanian pages typically 0.06–0.2
  const charHits = Math.min((text.match(SQ_CHARS)?.length ?? 0) / 20, 1);
  let score = Math.min(ratio / 0.08, 1) * 70 + charHits * 15;
  if (htmlLang?.toLowerCase().startsWith("sq") || htmlLang?.toLowerCase().startsWith("al")) score += 15;
  return Math.round(Math.min(score, 100));
}

export interface ShippingSignals {
  mentionsAlbania: boolean;
  lekPrices: boolean;
  albanianPhone: boolean;
  deliveryTerms: boolean;
  kosovo: boolean;
  macedonia: boolean;
  montenegro: boolean;
}

export function shippingSignals(text: string): ShippingSignals {
  return {
    mentionsAlbania: /shqip[eë]ri|tiran[aë]|rrethe(t|ve)?\b|durr[eë]s|shkod[eë]r|vlor[eë]|elbasan|kor[cç][eë]|fier\b|albania/i.test(text),
    lekPrices: /\d[\d.,\s]*\s?(lek[eë]?|all)\b|\b(lek[eë]?|all)\s?\d/i.test(text),
    albanianPhone: /\+?355[\s-]?\d/.test(text),
    deliveryTerms: /(d[eë]rges[aë]|transport|posta|shp[eë]rndarje|dor[eë]zim|porosi|falas)/i.test(text),
    kosovo: /kosov[eë]|prishtin[eë]|\+383/i.test(text),
    macedonia: /maqedoni|shkup|tetov[eë]|\+389/i.test(text),
    montenegro: /mal(i|in) i zi|ulqin|tivar|\+382/i.test(text),
  };
}

export function guessCountry(s: ShippingSignals, domain: string): "AL" | "XK" | "MK" | "ME" {
  if (/\.al$/.test(domain)) return "AL";
  if (/\.(xk|rks)$/.test(domain) || (s.kosovo && !s.lekPrices)) return "XK";
  if (/\.mk$/.test(domain) || (s.macedonia && !s.lekPrices)) return "MK";
  if (/\.me$/.test(domain) && s.montenegro) return "ME";
  return "AL";
}
