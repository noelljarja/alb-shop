/** Client for the website's worker API (runs in GitHub Actions or locally). */
import "dotenv/config";
import type { CandidateInput, CategoryReviewRequest, ClaimRequest, FinishRequest, ProductsRequest, ShopInfoRequest } from "../../src/shared/api";
import type { ClaimedShop } from "../../src/shared/types";

const BASE = (process.env.WORKER_API_URL ?? process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const TOKEN = process.env.WORKER_TOKEN ?? "";

if (!TOKEN) {
  console.error("WORKER_TOKEN is not set");
  process.exit(1);
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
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
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 3000 * 2 ** attempt));
  }
  throw lastErr;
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
      products: { id: number; name: string; shop: string }[];
    }>("GET", "/category-review"),
  categoryReviewAnswers: (req: CategoryReviewRequest) => call<{ categories: number; products: number; changed: number }>("POST", "/category-review", req),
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
