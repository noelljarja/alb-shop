import { db, schema } from "@/db";

const FALLBACK: Record<string, number> = { ALL: 1, EUR: 98, USD: 90, MKD: 1.6, GBP: 115, CHF: 104 };
let cache: { at: number; rates: Record<string, number> } | null = null;

export async function getRates(): Promise<Record<string, number>> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.rates;
  const rows = await db.select().from(schema.exchangeRates);
  const rates = { ...FALLBACK };
  for (const r of rows) rates[r.currency] = Number(r.rateToAll);
  rates.ALL = 1;
  cache = { at: Date.now(), rates };
  return rates;
}

export function toAll(amount: number | null | undefined, currency: string, rates: Record<string, number>): number | null {
  if (amount == null) return null;
  const rate = rates[currency.toUpperCase()];
  return rate ? Math.round(amount * rate * 100) / 100 : null;
}
