/**
 * Discovery worker: find new Albanian-language webshops, verify them and queue them for admin review.
 * Runs daily in GitHub Actions (discover.yml) or locally: `npm run worker:discover`.
 *
 * Sources (each candidate remembers which one found it):
 *   suggestion  – sites submitted through the public "Suggest a shop" form (always verified)
 *   seed        – data/seed-candidates.txt
 *   links       – outbound links on known shops' home pages and on data/discovery-sources.json "pages"
 *   search      – Brave Search API, when BRAVE_SEARCH_KEY is set (a few queries per run, rotating daily)
 *   gemini      – Google Search through Gemini ("grounding"), when GEMINI_API_KEY is set: rarely, one
 *                 request every GEMINI_SEARCH_DAYS days (default 7) covering 3 rotating queries, or when
 *                 GEMINI_SEARCH=1 (manual runs). Whether a free key allows it depends on Google's free
 *                 tier; if not, the run logs why and carries on.
 *
 * Every verified site is posted: passing ones as "pending" for review, the rest as "rejected" with an
 * "auto:" note, so they are not checked again every day (a re-check that passes revives them).
 *
 * Env: WORKER_API_URL, WORKER_TOKEN, BRAVE_SEARCH_KEY (optional), GEMINI_API_KEY (optional),
 *      GEMINI_SEARCH_MODEL (default gemini-2.5-flash), GEMINI_SEARCH_DAYS, GEMINI_SEARCH, TIME_BUDGET_MIN (default 50),
 *      MAX_VERIFY (default 250), SEARCH_QUERIES (per run, default 6), CONCURRENCY (default 6).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import { api } from "./lib/api";
import { CANDIDATE_MIN_SCORE, verifyCandidate, type Verification } from "../src/discovery/verify";
import { HttpClient } from "../src/scraper/http";
import { domainOf } from "../src/shared/normalize";
import type { CandidateInput } from "../src/shared/api";

const budgetMs = Number(process.env.TIME_BUDGET_MIN ?? 50) * 60_000;
const maxVerify = Number(process.env.MAX_VERIFY ?? 250);
const searchQueries = Number(process.env.SEARCH_QUERIES ?? 6);
const concurrency = Number(process.env.CONCURRENCY ?? 6);
const startedAt = Date.now();
const root = join(import.meta.dirname, "..");

function log(msg: string) {
  const t = ((Date.now() - startedAt) / 1000).toFixed(0).padStart(5);
  console.log(`[${t}s] ${msg}`);
}

/** Domains that are never shops we list: social networks, big platforms, payment, CDNs, government. */
const IGNORED_DOMAINS = [
  "facebook.com", "fb.com", "instagram.com", "tiktok.com", "youtube.com", "youtu.be", "twitter.com", "x.com",
  "linkedin.com", "pinterest.com", "whatsapp.com", "wa.me", "t.me", "telegram.org", "viber.com", "snapchat.com",
  "google.com", "google.al", "goo.gl", "g.page", "apple.com", "microsoft.com", "bing.com", "yahoo.com",
  "wordpress.org", "wordpress.com", "woocommerce.com", "shopify.com", "wix.com", "squarespace.com", "prestashop.com",
  "opencart.com", "magento.com", "elementor.com", "github.com", "cloudflare.com", "jsdelivr.net", "googleapis.com",
  "gstatic.com", "paypal.com", "visa.com", "mastercard.com", "stripe.com", "pokpay.io", "amazon.com", "ebay.com",
  "aliexpress.com", "temu.com", "shein.com", "trustpilot.com", "tripadvisor.com", "booking.com", "gov.al", "e-albania.al",
  "wikipedia.org", "creativecommons.org", "w3.org", "schema.org", "gravatar.com", "mailchimp.com", "hotjar.com",
];
const ALLOWED_TLDS = /\.(al|com|net|org|shop|store|online|eu|mk|me|xk|info|biz|co|app|tech|al\.com)$/i;

function isIgnored(domain: string): boolean {
  return IGNORED_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`)) || !ALLOWED_TLDS.test(domain);
}

type Source = "suggestion" | "seed" | `links:${string}` | `search:${string}`;
interface Pending {
  url: string;
  foundVia: Source;
  /** As submitted (suggestions are marked processed by their original URL) */
  original: string;
}

function readSources(): { pages: string[]; queries: string[] } {
  try {
    return JSON.parse(readFileSync(join(root, "data/discovery-sources.json"), "utf8"));
  } catch {
    return { pages: [], queries: [] };
  }
}

function readSeed(): string[] {
  try {
    return readFileSync(join(root, "data/seed-candidates.txt"), "utf8")
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, "").trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** Why a site did not pass, in words the admin can act on. */
function rejectReason(v: Verification): string {
  if (v.error || !v.detect) return "unreachable";
  const why: string[] = [];
  if (!v.detect.hasCommerceMarkup) why.push("no shop markup found");
  if (v.detect.languageScore < 30) why.push(`little Albanian text (${v.detect.languageScore}/100)`);
  if (v.score < CANDIDATE_MIN_SCORE) why.push(`score ${v.score} < ${CANDIDATE_MIN_SCORE}`);
  return why.join(", ") || `score ${v.score}`;
}

const toUrl = (s: string) => (/^https?:\/\//i.test(s) ? s : `https://${s}`);

/** External links on a page, as origin URLs. */
async function outboundOrigins(http: HttpClient, pageUrl: string): Promise<string[]> {
  const res = await http.get(pageUrl);
  const self = domainOf(res.url);
  const $ = cheerio.load(res.text);
  const out = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || !/^https?:\/\//i.test(href)) return;
    try {
      const u = new URL(href);
      const d = domainOf(u.toString());
      if (d && d !== self) out.add(`${u.protocol}//${u.host}`);
    } catch {
      /* bad URL */
    }
  });
  return [...out];
}

async function braveSearch(query: string, key: string): Promise<string[]> {
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=20`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Brave search ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { web?: { results?: { url: string }[] } };
  return (data.web?.results ?? []).map((r) => new URL(r.url).origin);
}

/**
 * Ask Gemini to search Google for Albanian webshops. Returns site origins found in the answer text and
 * in the cited sources (their titles are usually the site's domain; the links are Google redirects).
 */
async function geminiSearch(queries: string[], key: string): Promise<string[]> {
  const model = process.env.GEMINI_SEARCH_MODEL || "gemini-2.5-flash";
  const prompt = `Search Google for online shops (webshops where you can order and pay online) that sell in
Albanian to customers in Albania or Kosovo. Use these searches:
${queries.map((q) => `- ${q}`).join("\n")}
List the home page address of every such webshop you find, one per line, nothing else. Leave out
marketplaces like Facebook or Instagram, news sites, blogs and directories.`;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] } }[];
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${body.error?.message ?? "error"}`);
  const c = body.candidates?.[0];
  const text = [
    ...(c?.content?.parts ?? []).map((p) => p.text ?? ""),
    ...(c?.groundingMetadata?.groundingChunks ?? []).flatMap((g) => [g.web?.title ?? "", /grounding-api-redirect/.test(g.web?.uri ?? "") ? "" : (g.web?.uri ?? "")]),
  ].join("\n");
  const out = new Set<string>();
  for (const m of text.matchAll(/\b(?:https?:\/\/)?((?:[a-z0-9-]+\.)+(?:al|com|net|shop|store|online|eu|org|info|xk|mk|me|co|biz))\b/gi)) {
    out.add(`https://${m[1].toLowerCase()}`);
  }
  return [...out];
}

async function main() {
  const http = new HttpClient({ delayMs: 1500 });
  const { domains, shopUrls, suggestions } = await api.knownDomains();
  const known = new Set(domains);
  log(`Discovery: ${known.size} known domains, ${shopUrls.length} shops to mine, ${suggestions.length} suggestion(s)`);

  const queue: Pending[] = [];
  const queued = new Set<string>();
  /** Add a URL unless its domain is known, ignored or already queued. Suggestions skip the known check. */
  const add = (raw: string, foundVia: Source) => {
    let url: string;
    try {
      url = new URL(toUrl(raw.trim())).origin;
    } catch {
      return;
    }
    const d = domainOf(url);
    if (!d || queued.has(d) || isIgnored(d)) return;
    if (foundVia !== "suggestion" && known.has(d)) return;
    queued.add(d);
    queue.push({ url, foundVia, original: raw.trim() });
  };

  // 1. Suggestions from the public form: the user asked, so they are always checked (even if known).
  for (const s of suggestions) add(s, "suggestion");
  // 2. Seed list.
  for (const s of readSeed()) add(s, "seed");

  // 3. Outbound links from known shops and configured directory pages.
  const sources = readSources();
  const minePages = [...sources.pages.map((p) => ({ url: p, label: "directory" })), ...shopUrls.map((u) => ({ url: u, label: domainOf(u) }))];
  const limit = pLimit(concurrency);
  let mined = 0;
  await Promise.all(
    minePages.map((p) =>
      limit(async () => {
        if (Date.now() - startedAt > budgetMs * 0.25) return;
        try {
          for (const o of await outboundOrigins(http, p.url)) add(o, `links:${p.label}`);
          mined++;
        } catch {
          /* unreachable page */
        }
      }),
    ),
  );
  log(`Mined ${mined}/${minePages.length} pages for links`);

  // 4. Search API (optional), rotating through the query list day by day.
  const key = process.env.BRAVE_SEARCH_KEY;
  if (key && sources.queries.length) {
    const day = Math.floor(Date.now() / 86_400_000);
    const n = Math.min(searchQueries, sources.queries.length);
    for (let i = 0; i < n; i++) {
      const q = sources.queries[(day * n + i) % sources.queries.length];
      try {
        const results = await braveSearch(q, key);
        for (const r of results) add(r, `search:${q}`);
        log(`Search "${q}": ${results.length} results`);
      } catch (err) {
        log(`Search "${q}" failed: ${(err as Error).message}`);
      }
      await new Promise((r) => setTimeout(r, 1100)); // free tier: 1 query/second
    }
  } else {
    log("Search API skipped (BRAVE_SEARCH_KEY not set)");
  }

  // 5. Google search through Gemini: rarely (one request every few days, or on request).
  const gemini = process.env.GEMINI_API_KEY;
  const everyDays = Math.max(1, Number(process.env.GEMINI_SEARCH_DAYS ?? 7));
  const day = Math.floor(Date.now() / 86_400_000);
  const forced = process.env.GEMINI_SEARCH === "1" || process.env.GEMINI_SEARCH === "true";
  if (gemini && sources.queries.length && (forced || day % everyDays === 0)) {
    const round = Math.floor(day / everyDays);
    const qs = [0, 1, 2].map((i) => sources.queries[(round * 3 + i) % sources.queries.length]);
    try {
      const results = await geminiSearch(qs, gemini);
      for (const r of results) add(r, "search:gemini");
      log(`Gemini Google search (${qs.join(" | ")}): ${results.length} sites`);
    } catch (err) {
      log(`Gemini Google search skipped: ${(err as Error).message}`);
    }
  } else if (gemini) {
    log(`Gemini Google search: not today (runs every ${everyDays} days; next in ${everyDays - (day % everyDays)})`);
  }

  // Suggestions first, then seed, then the rest; cap the run.
  const rank = (p: Pending) => (p.foundVia === "suggestion" ? 0 : p.foundVia === "seed" ? 1 : 2);
  queue.sort((a, b) => rank(a) - rank(b));
  const todo = queue.slice(0, maxVerify);
  log(`Verifying ${todo.length} of ${queue.length} new site(s)`);

  const results: CandidateInput[] = [];
  let passed = 0;
  const flush = async () => {
    while (results.length) {
      const batch = results.splice(0, 100);
      await api.candidates(batch);
    }
  };
  await Promise.all(
    todo.map((p) =>
      limit(async () => {
        if (Date.now() - startedAt > budgetMs) return;
        const v = await verifyCandidate(http, p.url);
        const ok = v.ok;
        if (ok) passed++;
        results.push({
          url: p.foundVia === "suggestion" ? p.original : (v.detect?.url ?? p.url),
          name: v.detect?.name?.slice(0, 200) ?? null,
          foundVia: p.foundVia.slice(0, 100),
          detectedPlatform: v.detect?.platform ?? null,
          country: v.detect?.country ?? null,
          languageScore: v.detect?.languageScore ?? null,
          signals: { reasons: v.reasons, ...(v.error ? { error: v.error.slice(0, 200) } : {}) },
          score: v.score,
          status: ok ? "pending" : "rejected",
          notes: ok ? null : `auto: ${rejectReason(v)}`,
        });
        log(`${ok ? "✔" : "·"} ${p.url} score ${v.score} [${v.reasons.join(", ")}] via ${p.foundVia}`);
        if (results.length >= 50) await flush();
      }),
    ),
  );
  await flush();
  log(`Done: ${todo.length} verified, ${passed} queued for review`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
