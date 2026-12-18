/** Client for the website's worker API (runs in GitHub Actions or locally). */
import "dotenv/config";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import type { CandidateInput, CategoryReviewRequest, ClaimRequest, FinishRequest, ProductsRequest, ShopInfoRequest } from "../../src/shared/api";
import type { ClaimedShop } from "../../src/shared/types";

const BASE = (process.env.WORKER_API_URL ?? process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const TOKEN = process.env.WORKER_TOKEN ?? "";

if (!TOKEN) {
  console.error("WORKER_TOKEN is not set");
  process.exit(1);
}

// Node gives each address of a host only 250 ms to connect before trying the next one, which is tight
// for GitHub's runners in the US talking to servers in Europe. Applies to the scraper's requests too.
setDefaultAutoSelectFamilyAttemptTimeout(4000);

/** How long to keep trying while the website cannot be reached at all. */
const UNREACHABLE_MS = Number(process.env.UNREACHABLE_SEC ?? 240) * 1000;
const CONNECT_ERRORS = new Set([
  "ETIMEDOUT", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT",
]);

/** No connection to the website: the request never got there. */
export class UnreachableError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function connectErrorCode(err: unknown): string | undefined {
  const code = ((err as { cause?: { code?: string } }).cause?.code ?? "") as string;
  return CONNECT_ERRORS.has(code) ? code : undefined;
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const startedAt = Date.now();
  let attempt = 0;
  let connectAttempt = 0;
  for (;;) {
    let lastErr: unknown;
    try {
      const res = await fetch(`${BASE}/api/worker${path}`, {
        method,
        headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(110_000),
      });
      const text = await res.text();
      if (res.ok) return JSON.parse(text) as T;
      const err = new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
      // 4xx are permanent (auth, validation, lost lease); retry only server/network errors.
      if (res.status < 500) throw Object.assign(err, { permanent: true });
      lastErr = err;
    } catch (err) {
      if ((err as { permanent?: boolean }).permanent) throw err;
      const code = connectErrorCode(err);
      if (code) {
        const wait = Math.min(5000 * 2 ** connectAttempt++, 30_000);
        if (Date.now() - startedAt + wait > UNREACHABLE_MS) {
          throw new UnreachableError(`could not connect to the website after ${connectAttempt} tries (${code})`, { cause: err });
        }
        console.log(`No connection to the website (${code}); trying again in ${wait / 1000} s`);
        await sleep(wait);
        continue;
      }
      lastErr = err;
    }
    if (++attempt >= 4) throw lastErr;
    await sleep(3000 * 2 ** (attempt - 1));
  }
}

export const api = {
  claim: (req: ClaimRequest) => call<{ shops: ClaimedShop[] }>("POST", "/claim", req),
  products: (req: ProductsRequest) => call<{ upserted: number }>("POST", "/products", req),
  shopInfo: (req: ShopInfoRequest) => call<{ ok: boolean }>("POST", "/shop-info", req),
  finish: (req: FinishRequest) => call<{ deactivated: number }>("POST", "/finish", req),
  candidates: (candidates: CandidateInput[]) => call<{ inserted: number }>("POST", "/candidates", { candidates }),
  knownDomains: () => call<{ domains: string[]; shopUrls: string[]; suggestions: string[] }>("GET", "/known-domains"),
  categoryReview: () =>
    call<{
      categories: { id: number; parentId: number | null; name: string }[];
      shopCategories: { id: number; shop: string; path: string; products: number; samples: string[] }[];
      products: { id: number; name: string; shop: string; path: string | null }[];
    }>("GET", "/category-review"),
  categoryReviewAnswers: (req: CategoryReviewRequest) => call<{ categories: number; products: number; changed: number }>("POST", "/category-review", req),
  recategorizeShops: () => call<{ categories: { written: number; total: number }; shops: number[] }>("GET", "/recategorize"),
  recategorize: (shopId: number) => call<{ remapped: number; products: number }>("POST", "/recategorize", { shopId }),
};

export function runId(prefix = "run"): string {
  const gh = process.env.GITHUB_RUN_ID;
  const shard = process.env.SHARD ?? "0";
  return gh ? `${prefix}-${gh}-${process.env.GITHUB_RUN_ATTEMPT ?? 1}-${shard}` : `${prefix}-local-${Date.now()}-${shard}`;
}

export function githubRunUrl(): string | undefined {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  return GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : undefined;
}
