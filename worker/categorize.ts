/**
 * First re-sorts every shop with the current keyword rules (so changed rules apply without anyone
 * pressing the admin button). Then the AI category review: asks Google Gemini (free tier) for the category of every product not answered yet
 * (once per product), and about the shop categories the keyword rules cannot settle, and stores the
 * answers on the website. See src/lib/category-review.ts for what gets queued. Runs once a day in GitHub
 * Actions (categorize.yml) or locally:
 *   npx tsx worker/categorize.ts
 *
 * Env: WORKER_API_URL, WORKER_TOKEN, GEMINI_API_KEY,
 *      GEMINI_MODEL: models to use, comma-separated (default gemini-3.5-flash-lite,gemini-3.6-flash). The
 *      next one is asked only while the one before is overloaded or unavailable.
 *      MAX_REQUESTS (default 10): the Gemini requests one run may make; 100 products each.
 *      PAUSE_MS (default 4500): pause between requests.
 * Stops quietly at the free tier's daily limit; the next day's run continues. While Gemini is overloaded
 * it waits an hour before asking again, a few times a run at most.
 * Before the products, the gift helper learns from requests it handled badly (worker/gifts.ts).
 * The category review sends only public shop names, shop category names and product names; the gift step
 * sends what visitors asked for, scrubbed of names and numbers. Without GEMINI_API_KEY it only re-sorts.
 */
import "dotenv/config";
import { appendFileSync } from "node:fs";
import { learnGifts } from "./gifts";

const KEY = process.env.GEMINI_API_KEY ?? "";
const MODELS = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-3.6-flash").split(",").map((m) => m.trim()).filter(Boolean);
/** The model in use: moves to the next one when this one is overloaded or unavailable, back to the first after a wait. */
let modelIndex = 0;
const MAX_REQUESTS = Number(process.env.MAX_REQUESTS ?? 10);
const CATEGORY_BATCH = 20;
const PRODUCT_BATCH = 100;
/** The free tier allows about 15 requests a minute. */
const PAUSE_MS = Number(process.env.PAUSE_MS ?? 4500);
let requests = 0;

/** Nothing more to get from Gemini now: the rest waits for the next run. */
class StopForNow extends Error {}
/** Gemini answered, but not usably. Asking the same again gives the same, so the batch is skipped. */
class BadAnswer extends Error {}

/** Wait after an overloaded Gemini (5xx) or a lost connection. */
const BUSY_WAIT_MS = Number(process.env.BUSY_WAIT_SEC ?? 3600) * 1000;
/** Such waits in one run; the workflow's timeout leaves room for them. */
const MAX_BUSY_WAITS = 4;
let busyWaits = 0;
/** Wait after a 429, which is usually the per-minute limit. A second one is the daily limit. */
const RATE_WAIT_MS = Number(process.env.RATE_WAIT_SEC ?? 65) * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Tree = { id: number; parentId: number | null; name: string }[];

function treeText(tree: Tree): string {
  const lines: string[] = [];
  for (const top of tree.filter((c) => c.parentId == null)) {
    lines.push(`${top.id}: ${top.name}`);
    for (const c of tree.filter((x) => x.parentId === top.id)) lines.push(`  ${c.id}: ${c.name}`);
  }
  return lines.join("\n");
}

async function gemini<T>(prompt: string, schema: object): Promise<T> {
  let rateLimited = false;
  for (;;) {
    if (requests >= MAX_REQUESTS) throw new StopForNow("request budget for this run used up");
    requests++;
    let status = 0;
    let raw = "";
    try {
      const res = await ask(prompt, schema, MODELS[modelIndex]);
      status = res.status;
      raw = await res.text();
    } catch (err) {
      status = 0; // no answer: timeout or lost connection
      raw = (err as Error).message;
    }
    if (status === 429) {
      if (rateLimited) throw new StopForNow("Gemini rate limit reached");
      rateLimited = true;
      await sleep(RATE_WAIT_MS);
      continue;
    }
    // Overloaded, or a model this key cannot use (any more): try the next model at once.
    if ((status === 0 || status >= 500 || status === 404) && modelIndex < MODELS.length - 1) {
      console.log(`${MODELS[modelIndex]} did not answer (${status || raw}); trying ${MODELS[modelIndex + 1]}`);
      modelIndex++;
      continue;
    }
    if (status === 0 || status >= 500) {
      modelIndex = 0;
      if (busyWaits >= MAX_BUSY_WAITS) throw new StopForNow(`Gemini is not available right now (${status || raw})`);
      busyWaits++;
      console.log(`Gemini did not answer (${status || raw}); trying again in ${BUSY_WAIT_MS / 60_000} minutes`);
      await sleep(BUSY_WAIT_MS);
      continue;
    }
    // Anything else (a wrong key, an unknown model) needs a person: fail the run.
    if (status !== 200) throw new Error(`Gemini ${status}: ${raw.slice(0, 300)}`);
    await sleep(PAUSE_MS);
    try {
      const body = JSON.parse(raw) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const answer = JSON.parse(body.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
      if (!Array.isArray(answer)) throw new Error("not a list");
      return answer as T;
    } catch (err) {
      throw new BadAnswer(`unreadable answer: ${(err as Error).message}`);
    }
  }
}

/** Runs one batch; an unreadable answer costs only that batch, which stays in the queue. */
async function orSkip<T>(batch: Promise<T[]>): Promise<T[]> {
  try {
    return await batch;
  } catch (err) {
    if (!(err instanceof BadAnswer)) throw err;
    console.log(`Skipped a batch: ${err.message}`);
    return [];
  }
}

function ask(prompt: string, schema: object, model: string) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema },
    }),
    signal: AbortSignal.timeout(90_000),
  });
}

const RULES = `You sort products of Albanian-language webshops into the category tree below.
Answer only with ids from the tree. Prefer a subcategory (indented) when one clearly fits, else its
top-level category. Use null when nothing fits. Names may be Albanian, English, Italian or Macedonian.
Judge what the product itself is, not words in its name: "Çantë për laptop" is a laptop bag, "ngjyrë
kafe" means brown, "Përpunues ushqimi" is a kitchen appliance, a book about cars is a book.`;

async function reviewShopCategories(tree: Tree, items: { id: number; shop: string; path: string; products: number; samples: string[] }[]) {
  const answers: { id: number; categoryId: number | null; mixed: boolean }[] = [];
  for (let i = 0; i < items.length; i += CATEGORY_BATCH) {
    const batch = items.slice(i, i + CATEGORY_BATCH);
    const prompt = `${RULES}

For each shop category, look at its name and sample products. If the products clearly belong to
different top-level categories, set "mixed": true (then each product is sorted on its own) and give the
most common category as "categoryId". Otherwise "mixed": false.

Category tree:
${treeText(tree)}

Shop categories:
${batch.map((c) => `- id ${c.id}: shop "${c.shop}", category "${c.path}", ${c.products} products, e.g. ${c.samples.map((s) => `"${s}"`).join(", ")}`).join("\n")}`;
    const res = await orSkip(gemini<{ id: number; categoryId: number | null; mixed: boolean }[]>(prompt, {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { id: { type: "INTEGER" }, categoryId: { type: "INTEGER", nullable: true }, mixed: { type: "BOOLEAN" } },
        required: ["id", "categoryId", "mixed"],
      },
    }));
    const ids = new Set(batch.map((c) => c.id));
    answers.push(...res.filter((a) => ids.has(a.id)));
  }
  return answers;
}

type Product = { id: number; name: string; shop: string; path: string | null };

/** Sorts products into `answers` as they come, so that a stop half-way keeps what was answered. */
async function reviewProducts(tree: Tree, items: Product[], answers: { id: number; categoryId: number | null }[]) {
  for (let i = 0; i < items.length; i += PRODUCT_BATCH) {
    const batch = items.slice(i, i + PRODUCT_BATCH);
    const prompt = `${RULES}

The shop's own category is a hint, not the answer: shops file things loosely. Use null for entries that
are not a product (a menu label or category name such as "Shtëpi & Zyre", an article, a gift card).

Category tree:
${treeText(tree)}

Products:
${batch.map((p) => `- id ${p.id}: "${p.name}" (shop ${p.shop}${p.path ? `, shop category "${p.path}"` : ""})`).join("\n")}`;
    const res = await orSkip(gemini<{ id: number; categoryId: number | null }[]>(prompt, {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { id: { type: "INTEGER" }, categoryId: { type: "INTEGER", nullable: true } },
        required: ["id", "categoryId"],
      },
    }));
    const ids = new Set(batch.map((p) => p.id));
    answers.push(...res.filter((a) => ids.has(a.id)));
  }
}

/** Re-sorts every shop with the keyword rules, one request per shop. A shop that fails is skipped. */
async function resort(api: typeof import("./lib/api").api, UnreachableError: typeof import("./lib/api").UnreachableError) {
  const { categories, shops } = await api.recategorizeShops();
  console.log(`Categories: ${categories.written} of ${categories.total} updated from data/categories.json`);
  let moved = 0;
  let failed = 0;
  for (const shopId of shops) {
    try {
      moved += (await api.recategorize(shopId)).products;
    } catch (err) {
      if (err instanceof UnreachableError) throw err;
      failed++;
      console.log(`Re-sorting shop ${shopId} failed: ${(err as Error).message}`);
    }
  }
  console.log(`Re-sorted ${shops.length} shops with the keyword rules: ${moved} products moved${failed ? `, ${failed} shops failed` : ""}.`);
}

async function main() {
  if (!process.env.WORKER_API_URL || !process.env.WORKER_TOKEN) {
    console.log("WORKER_API_URL or WORKER_TOKEN is not set: nothing to do.");
    return;
  }
  // Imported only now: it exits when WORKER_TOKEN is missing.
  const { api, UnreachableError } = await import("./lib/api");
  await resort(api, UnreachableError);
  if (!KEY) {
    console.log("GEMINI_API_KEY is not set: no AI review.");
    return;
  }
  // First, because it needs only a few requests. Whatever goes wrong there must not stop the category review.
  try {
    await learnGifts(api, gemini);
  } catch (err) {
    if (err instanceof UnreachableError) throw err;
    if (err instanceof StopForNow) {
      console.log(`Stopping early: ${err.message}`);
      return;
    }
    console.log(`Gift helper: skipped (${(err as Error).message.slice(0, 200)})`);
  }
  const queue = await api.categoryReview();
  console.log(`Queue: ${queue.shopCategories.length} shop categories, ${queue.products.length}${queue.products.length >= 1000 ? "+" : ""} products (models ${MODELS.join(", ")})`);
  const validIds = new Set(queue.categories.map((c) => c.id));
  const clean = <T extends { categoryId: number | null }>(a: T): T => ({ ...a, categoryId: a.categoryId != null && validIds.has(a.categoryId) ? a.categoryId : null });

  let stored = 0;
  let changed = 0;
  const save = async (categories: { id: number; categoryId: number | null; mixed: boolean }[], products: { id: number; categoryId: number | null }[]) => {
    if (!categories.length && !products.length) return;
    const r = await api.categoryReviewAnswers({ categories, products });
    stored += r.products;
    changed += r.changed;
  };
  try {
    await save((await reviewShopCategories(queue.categories, queue.shopCategories)).map(clean), []);
    // Products: answers are stored after every 5 requests, so a stop loses little; the queue then
    // holds the next unanswered products.
    const tried = new Set<number>();
    let items = queue.products;
    // Products Gemini skipped come back in the queue; stop when only those are left.
    while (items.some((p) => !tried.has(p.id))) {
      items = items.filter((p) => !tried.has(p.id));
      for (const p of items) tried.add(p.id);
      for (let i = 0; i < items.length; i += PRODUCT_BATCH * 5) {
        const answers: { id: number; categoryId: number | null }[] = [];
        try {
          await reviewProducts(queue.categories, items.slice(i, i + PRODUCT_BATCH * 5), answers);
        } finally {
          await save([], answers.map(clean));
        }
      }
      items = (await api.categoryReview()).products;
    }
  } catch (err) {
    if (!(err instanceof StopForNow)) throw err;
    console.log(`Stopping early: ${err.message}`);
  }
  console.log(`Stored ${stored} product answers; ${changed} products and shop categories updated (${requests} Gemini requests).`);
}

main().catch(async (err) => {
  if (process.env.WORKER_TOKEN && process.env.GITHUB_ACTIONS) {
    // Some GitHub machines cannot reach the website: the workflow then tries once on another one.
    const { UnreachableError } = await import("./lib/api");
    if (err instanceof UnreachableError && requests === 0 && process.env.GITHUB_OUTPUT && !process.env.LAST_TRY) {
      appendFileSync(process.env.GITHUB_OUTPUT, "unreachable=1\n");
      console.log(`::warning::${err.message}. Trying on another machine.`);
      return;
    }
  }
  console.error(err);
  process.exit(1);
});
