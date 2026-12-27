/** Zod schemas for the worker API. Used by the route handlers (validation) and the worker (types). */
import { z } from "zod";

export const categorySchema = z.object({
  externalId: z.string().min(1).max(191),
  name: z.string().min(1).max(255),
  path: z.string().max(1000).optional(),
  url: z.string().max(1000).optional(),
});

export const productSchema = z.object({
  externalId: z.string().min(1).max(191),
  name: z.string().min(1).max(500),
  url: z.string().url().max(1000),
  imageUrl: z.string().max(1000).nullish(),
  price: z.number().nonnegative().nullish(),
  salePrice: z.number().nonnegative().nullish(),
  currency: z.string().length(3).nullish(),
  inStock: z.boolean().optional(),
  brand: z.string().max(150).nullish(),
  description: z.string().max(2000).nullish(),
  category: categorySchema.nullish(),
});

export const cursorSchema = z
  .object({
    page: z.number().int().optional(),
    offset: z.number().int().optional(),
    listingIndex: z.number().int().optional(),
    nextUrl: z.string().nullish(),
    passRunId: z.string().optional(),
    seen: z.number().int().optional(),
  })
  .nullable();

export const claimRequest = z.object({
  runId: z.string().min(1).max(64),
  limit: z.number().int().min(1).max(20).default(1),
  shopId: z.number().int().optional(),
  githubRunUrl: z.string().max(500).optional(),
  /** Whether this worker can run a headless browser */
  browser: z.boolean().default(true),
});

export const productsRequest = z.object({
  shopId: z.number().int(),
  runId: z.string().min(1).max(64),
  products: z.array(productSchema).max(250),
  cursor: cursorSchema,
  pages: z.number().int().default(1),
});

export const finishRequest = z.object({
  shopId: z.number().int(),
  runId: z.string().min(1).max(64),
  /** complete = a full pass over the catalogue finished, so unseen products can be deactivated */
  complete: z.boolean(),
  status: z.enum(["success", "partial", "error"]),
  error: z.string().max(4000).optional(),
  /** Whether the shop's pages turned out to need a browser. A "partial" with an error and this set hands the shop to a worker that has one. */
  needsBrowser: z.boolean().optional(),
});

export const shopInfoRequest = z.object({
  shopId: z.number().int(),
  runId: z.string().min(1).max(64),
  platform: z.enum(["woocommerce", "shopify", "prestashop", "opencart", "magento", "generic", "custom", "browser"]),
  needsBrowser: z.boolean(),
  logoUrl: z.string().max(1000).nullish(),
  currency: z.string().length(3).optional(),
  country: z.enum(["AL", "XK", "MK", "ME", "OT"]).optional(),
  languageScore: z.number().int().optional(),
});

export const candidateSchema = z.object({
  url: z.string().url(),
  name: z.string().max(200).nullish(),
  foundVia: z.string().max(100),
  detectedPlatform: z.string().max(30).nullish(),
  country: z.string().length(2).nullish(),
  languageScore: z.number().int().nullish(),
  signals: z.record(z.string(), z.unknown()).optional(),
  score: z.number().int(),
  /** Below-threshold sites are stored as rejected (with a note) so discovery does not re-check them daily. */
  status: z.enum(["pending", "rejected"]).default("pending"),
  notes: z.string().max(500).nullish(),
});

export const candidatesRequest = z.object({ candidates: z.array(candidateSchema).max(200) });

export type ClaimRequest = z.input<typeof claimRequest>;
export type ProductsRequest = z.input<typeof productsRequest>;
export type FinishRequest = z.input<typeof finishRequest>;
export type ShopInfoRequest = z.input<typeof shopInfoRequest>;
export type CandidateInput = z.input<typeof candidateSchema>;

/** Answers of the AI category review (worker/categorize.ts → /api/worker/category-review). */
export const categoryReviewRequest = z.object({
  categories: z
    .array(z.object({ id: z.number().int(), categoryId: z.number().int().nullable(), mixed: z.boolean() }))
    .max(200)
    .default([]),
  products: z.array(z.object({ id: z.number().int(), categoryId: z.number().int().nullable() })).max(1000).default([]),
});
export type CategoryReviewRequest = z.input<typeof categoryReviewRequest>;

/** Re-sort one shop with the keyword rules (worker/categorize.ts → /api/worker/recategorize). */
export const recategorizeRequest = z.object({ shopId: z.number().int() });

/** What Gemini proposes for the gift helper (worker/gifts.ts → /api/worker/gift-review); checked in src/lib/gift-learning.ts. */
export const giftReviewRequest = z.object({
  reviewed: z.array(z.uuid()).max(100).default([]),
  words: z
    .array(z.object({ word: z.string().max(60), kind: z.enum(["recipient", "interest", "occasion", "filler"]), tag: z.string().max(40).nullish(), prefix: z.boolean().nullish() }))
    .max(200)
    .default([]),
  ideas: z
    .array(
      z.object({
        sq: z.string().max(80),
        en: z.string().max(80),
        searches: z.array(z.string().max(80)).max(10),
        categories: z.array(z.string().max(120)).max(10),
        gender: z.enum(["f", "m"]).nullish(),
        ageFrom: z.number().int(),
        ageTo: z.number().int(),
        interests: z.array(z.string().max(40)).max(10).nullish().transform((v) => v ?? []),
        occasions: z.array(z.string().max(40)).max(15).nullish().transform((v) => v ?? []),
      }),
    )
    .max(50)
    .default([]),
});
export type GiftReviewRequest = z.input<typeof giftReviewRequest>;

/** 384 bytes, base64: what the image model read from a photo (src/shared/image-search.ts). */
export const vectorField = z.string().regex(/^[A-Za-z0-9+/]{512}$/);
export const imageVectorsRequest = z.object({
  images: z.array(z.object({ id: z.number().int().positive(), hash: z.string().regex(/^[0-9a-f]{16}$/), vector: vectorField.nullable() })).max(200),
});
export type ImageVectorsRequest = z.infer<typeof imageVectorsRequest>;
