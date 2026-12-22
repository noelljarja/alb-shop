"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { checkCredentials, createSession, destroySession, hashPassword, requireAdmin } from "@/lib/auth";
import { createShop, deleteShopCascade, mapShopCategories, recategorizeAll, uniqueSlug } from "@/lib/shops";
import { dispatchWorkflow } from "@/lib/github";
import { forgetLearned } from "@/lib/gift-learning";
import { invalidateCategorizer } from "@/lib/categories";
import { PLATFORMS } from "@/db/schema";
import type { AdapterConfig, Platform } from "@/shared/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const COUNTRIES = ["AL", "XK", "MK", "ME", "OT"] as const;
type Country = (typeof COUNTRIES)[number];
const country = (v: string): Country => (COUNTRIES.includes(v as Country) ? (v as Country) : "AL");
const platform = (v: string): Platform => (PLATFORMS.includes(v as Platform) ? (v as Platform) : "generic");

// ---------- auth ----------

export async function login(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const user = str(form, "user");
  const ok = await checkCredentials(user, String(form.get("password") ?? ""));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "Wrong username or password" };
  }
  await createSession(user);
  redirect("/admin");
}

export async function logout() {
  await destroySession();
  redirect("/admin/login");
}

// ---------- shops ----------

/** Build adapter config from the form; the JSON textarea wins when it is filled in. */
function adapterConfigFrom(form: FormData): AdapterConfig | null {
  const json = str(form, "adapterConfigJson");
  if (json) {
    try {
      return JSON.parse(json) as AdapterConfig;
    } catch {
      throw new Error("Adapter config is not valid JSON");
    }
  }
  const cfg: AdapterConfig = {};
  const lines = (k: string) => str(form, k).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines("listingUrls").length) cfg.listingUrls = lines("listingUrls");
  if (lines("sitemapUrls").length) cfg.sitemapUrls = lines("sitemapUrls");
  if (str(form, "productUrlPattern")) cfg.productUrlPattern = str(form, "productUrlPattern");
  if (str(form, "sel_item") && str(form, "sel_name") && str(form, "sel_link")) {
    cfg.selectors = {
      item: str(form, "sel_item"),
      name: str(form, "sel_name"),
      link: str(form, "sel_link"),
      price: str(form, "sel_price") || undefined,
      salePrice: str(form, "sel_salePrice") || undefined,
      image: str(form, "sel_image") || undefined,
      nextPage: str(form, "sel_nextPage") || undefined,
      outOfStock: str(form, "sel_outOfStock") || undefined,
    };
  }
  if (Number(str(form, "maxPagesPerRun")) > 0) cfg.maxPagesPerRun = Number(str(form, "maxPagesPerRun"));
  if (Number(str(form, "delayMs")) > 0) cfg.delayMs = Number(str(form, "delayMs"));
  return Object.keys(cfg).length ? cfg : null;
}

export async function addShop(form: FormData) {
  await requireAdmin();
  const id = await createShop({
    name: str(form, "name") || str(form, "url"),
    url: str(form, "url"),
    country: country(str(form, "country")),
    currency: str(form, "currency").toUpperCase() || "ALL",
    platform: platform(str(form, "platform")),
    logoUrl: str(form, "logoUrl") || null,
    languageScore: Number(str(form, "languageScore")) || null,
    adapterConfig: adapterConfigFrom(form),
    source: "manual",
    featured: form.get("featured") === "on",
    detected: true,
  });
  revalidatePath("/admin/shops");
  redirect(`/admin/shops/${id}?msg=created`);
}

export async function updateShop(id: number, form: FormData) {
  await requireAdmin();
  const name = str(form, "name");
  const slugInput = str(form, "slug");
  await db
    .update(schema.shops)
    .set({
      name,
      slug: await uniqueSlug(slugInput || name, id),
      url: str(form, "url"),
      logoUrl: str(form, "logoUrl") || null,
      country: country(str(form, "country")),
      currency: str(form, "currency").toUpperCase() || "ALL",
      platform: platform(str(form, "platform")),
      featured: form.get("featured") === "on",
      shipsToAl: form.get("shipsToAl") === "on",
      syncIntervalHours: Math.max(1, Number(str(form, "syncIntervalHours")) || 24),
      descriptionSq: str(form, "descriptionSq") || null,
      descriptionEn: str(form, "descriptionEn") || null,
      adapterConfig: adapterConfigFrom(form),
      updatedAt: sql`NOW()`,
    })
    .where(eq(schema.shops.id, id));
  revalidatePath(`/admin/shops/${id}`);
  redirect(`/admin/shops/${id}?msg=saved`);
}

export async function setShopStatus(id: number, status: "active" | "paused") {
  await requireAdmin();
  await db
    .update(schema.shops)
    .set({ status, ...(status === "active" ? { consecutiveErrors: 0, nextSyncAt: sql`NOW()` } : {}) })
    .where(eq(schema.shops.id, id));
  redirect(`/admin/shops/${id}?msg=${status}`);
}

/** Mark the shop due now, restart its pass, and start the GitHub workflow if configured. */
export async function syncNow(id: number, restart: boolean) {
  await requireAdmin();
  await db
    .update(schema.shops)
    .set({
      nextSyncAt: sql`NOW()`,
      consecutiveErrors: 0,
      status: sql`IF(status = 'error', 'active', status)`,
      ...(restart ? { syncCursor: null, currentRunId: null } : {}),
    })
    .where(eq(schema.shops.id, id));
  const r = await dispatchWorkflow("sync.yml", { shop_id: String(id) });
  redirect(`/admin/shops/${id}?msg=${r.ok ? "dispatched" : "queued"}`);
}

export async function deleteShop(id: number, form: FormData) {
  await requireAdmin();
  if (str(form, "confirm") !== "DELETE") redirect(`/admin/shops/${id}?msg=confirm`);
  await deleteShopCascade(id);
  redirect("/admin/shops?msg=deleted");
}

// ---------- candidates ----------

export async function approveCandidate(id: number) {
  await requireAdmin();
  const [c] = await db.select().from(schema.shopCandidates).where(eq(schema.shopCandidates.id, id));
  if (!c) redirect("/admin/candidates");
  const shopId = await createShop({
    name: c.name || c.domain,
    url: c.url,
    country: country(c.country ?? "AL"),
    currency: c.country === "XK" || c.country === "ME" || c.country === "OT" ? "EUR" : c.country === "MK" ? "MKD" : "ALL",
    platform: platform(c.detectedPlatform ?? "generic"),
    languageScore: c.languageScore,
    source: c.foundVia === "suggestion" ? "suggested" : "discovered",
    detected: false, // let the worker re-detect on first sync
  });
  await db.update(schema.shopCandidates).set({ status: "approved", reviewedAt: sql`NOW()` }).where(eq(schema.shopCandidates.id, id));
  redirect(`/admin/shops/${shopId}?msg=approved`);
}

export async function rejectCandidate(id: number) {
  await requireAdmin();
  await db.update(schema.shopCandidates).set({ status: "rejected", reviewedAt: sql`NOW()` }).where(eq(schema.shopCandidates.id, id));
  revalidatePath("/admin/candidates");
}

export async function addCandidateManually(form: FormData) {
  await requireAdmin();
  redirect(`/admin/shops/new?url=${encodeURIComponent(str(form, "url"))}`);
}

// ---------- categories ----------

export async function mapCategories(form: FormData) {
  await requireAdmin();
  const ids = form.getAll("ids").map(Number).filter(Boolean);
  const target = str(form, "categoryId");
  await mapShopCategories(ids, target ? Number(target) : null);
  revalidatePath("/admin/categories");
}

/** Forget the AI review's answers: mappings go back to the keyword rules and may be reviewed again. */
export async function resetAiCategories() {
  await requireAdmin();
  await db.update(schema.shopCategories).set({ mappingSource: "auto", aiCheckedAt: null, mixed: false }).where(eq(schema.shopCategories.mappingSource, "ai"));
  await db.update(schema.shopCategories).set({ aiCheckedAt: null }).where(sql`${schema.shopCategories.aiCheckedAt} IS NOT NULL`);
  await db.update(schema.products).set({ aiCategoryId: null }).where(sql`${schema.products.aiCategoryId} IS NOT NULL`);
  const r = await recategorizeAll();
  redirect(`/admin/categories?msg=remapped-${r.remapped}-${r.products}`);
}

export async function rerunCategorizer() {
  await requireAdmin();
  const r = await recategorizeAll();
  redirect(`/admin/categories?msg=remapped-${r.remapped}-${r.products}`);
}

export async function updateCategory(id: number, form: FormData) {
  await requireAdmin();
  const keywords = str(form, "keywords").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  await db
    .update(schema.categories)
    .set({ nameSq: str(form, "nameSq"), nameEn: str(form, "nameEn"), icon: str(form, "icon") || null, keywords })
    .where(eq(schema.categories.id, id));
  invalidateCategorizer();
  revalidatePath("/admin/categories/tree");
}

// ---------- settings ----------

export async function saveSettings(form: FormData) {
  await requireAdmin();
  for (const cur of ["EUR", "USD", "MKD", "GBP"]) {
    const v = Number(str(form, `rate_${cur}`));
    if (v > 0) {
      await db
        .insert(schema.exchangeRates)
        .values({ currency: cur, rateToAll: v, manual: form.get(`manual_${cur}`) === "on" })
        .onDuplicateKeyUpdate({ set: { rateToAll: v, manual: form.get(`manual_${cur}`) === "on", updatedAt: sql`NOW()` } });
    }
  }
  const optOut = str(form, "optOut").split(/[\s,]+/).map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "")).filter(Boolean);
  await db.insert(schema.settings).values({ key: "optOutDomains", value: optOut }).onDuplicateKeyUpdate({ set: { value: optOut } });
  // Opted-out shops are paused right away.
  for (const d of optOut) await db.update(schema.shops).set({ status: "paused" }).where(eq(schema.shops.domain, d));
  redirect("/admin/settings?msg=saved");
}

export async function runDiscoveryNow() {
  await requireAdmin();
  const r = await dispatchWorkflow("discover.yml");
  redirect(`/admin/candidates?msg=${r.ok ? "discovery-started" : "github-not-configured"}`);
}

// ---------- stats users ----------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addUser(form: FormData) {
  await requireAdmin();
  const name = str(form, "name").slice(0, 120);
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !EMAIL.test(email)) redirect("/admin/users?msg=invalid-name-or-email");
  if (password.length < 10) redirect("/admin/users?msg=password-needs-10-characters");
  const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  if (exists) redirect("/admin/users?msg=email-already-exists");
  await db.insert(schema.users).values({ name, email, passwordHash: await hashPassword(password) });
  redirect("/admin/users?msg=user-added");
}

export async function setUserActive(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("id"));
  await db.update(schema.users).set({ active: form.get("active") === "1" }).where(eq(schema.users.id, id));
  revalidatePath("/admin/users");
}

export async function resetUserPassword(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("id"));
  const password = String(form.get("password") ?? "");
  if (password.length < 10) redirect("/admin/users?msg=password-needs-10-characters");
  await db.update(schema.users).set({ passwordHash: await hashPassword(password) }).where(eq(schema.users.id, id));
  redirect("/admin/users?msg=password-changed");
}

export async function deleteUser(form: FormData) {
  await requireAdmin();
  await db.delete(schema.users).where(eq(schema.users.id, Number(form.get("id"))));
  redirect("/admin/users?msg=user-deleted");
}

// ---------- gift helper ----------

/** Take back a word or gift idea the daily learning step added. */
export async function forgetGiftLearning(form: FormData) {
  await requireAdmin();
  await forgetLearned(str(form, "kind") === "idea" ? "idea" : "word", str(form, "key"));
  revalidatePath("/admin/gifts");
  redirect("/admin/gifts?msg=saved");
}
