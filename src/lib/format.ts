const ZERO_DECIMALS = new Set(["ALL", "MKD"]);

export function formatPrice(amount: number | null | undefined, currency: string, locale: string): string {
  if (amount == null) return "";
  const cur = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(locale === "en" ? "en-GB" : "sq-AL", {
      style: "currency",
      currency: cur,
      maximumFractionDigits: ZERO_DECIMALS.has(cur) ? 0 : 2,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount} ${cur}`;
  }
}

export function formatNumber(n: number, locale: string): string {
  return new Intl.NumberFormat(locale === "en" ? "en-GB" : "sq-AL").format(n);
}

export function catName(c: { nameSq: string; nameEn: string }, locale: string): string {
  return locale === "en" ? c.nameEn : c.nameSq;
}

/** Build a query string from params, dropping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    sp.set(k, v === true ? "1" : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
