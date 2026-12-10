/**
 * Score a candidate site: is it an online shop, in Albanian, that sells/ships to Albania?
 * Used by the discovery job and the seed-list builder.
 */
import { detectShop, type DetectResult } from "../scraper/detect";
import type { HttpClient } from "../scraper/http";

export interface Verification {
  url: string;
  ok: boolean;
  score: number;
  reasons: string[];
  detect?: DetectResult;
  error?: string;
}

/** Minimum score to auto-suggest a candidate for review (the admin still approves). */
export const CANDIDATE_MIN_SCORE = 45;

export async function verifyCandidate(http: HttpClient, url: string): Promise<Verification> {
  let d: DetectResult;
  try {
    d = await detectShop(http, url);
  } catch (err) {
    return { url, ok: false, score: 0, reasons: ["unreachable"], error: (err as Error).message };
  }
  const reasons: string[] = [];
  let score = Math.round(d.languageScore * 0.4);
  reasons.push(`albanian:${d.languageScore}`);
  if (d.hasCommerceMarkup) {
    score += 25;
    reasons.push("commerce");
  }
  if (d.apiConfirmed) {
    score += 10;
    reasons.push(`api:${d.platform}`);
  }
  let ship = 0;
  if (d.shipping.mentionsAlbania) ship += 10;
  if (d.shipping.lekPrices) ship += 10;
  if (d.shipping.albanianPhone) ship += 5;
  if (d.shipping.deliveryTerms) ship += 5;
  if (d.domain.endsWith(".al")) ship += 10;
  score += Math.min(ship, 30);
  if (ship) reasons.push(`albania:${ship}`);
  if (d.needsBrowser) reasons.push("needs-browser");
  const ok = d.hasCommerceMarkup && d.languageScore >= 30 && score >= CANDIDATE_MIN_SCORE;
  return { url: d.url, ok, score: Math.min(score, 100), reasons, detect: d };
}
