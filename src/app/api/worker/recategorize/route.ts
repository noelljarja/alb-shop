import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { invalidateCategorizer } from "@/lib/categories";
import { syncCategoryTree } from "@/shared/category-sync";
import { recategorizeAll } from "@/lib/shops";
import { checkWorkerAuth } from "@/lib/worker-auth";
import { workerRoute } from "@/lib/worker-route";
import { recategorizeRequest } from "@/shared/api";

export const dynamic = "force-dynamic";

/**
 * Brings the category tree in line with data/categories.json (the host may not run the start-up step),
 * then lists the shops that have products, for re-sorting one at a time (one request stays inside the
 * host's time limit).
 */
export async function GET(req: Request) {
  const denied = checkWorkerAuth(req);
  if (denied) return denied;
  const categories = await syncCategoryTree(async (q, p) => (await pool.execute(q, p as never[]))[0]);
  invalidateCategorizer();
  const [rows] = (await db.execute(sql`SELECT DISTINCT shop_id AS id FROM products ORDER BY shop_id`)) as unknown as [{ id: number }[]];
  return NextResponse.json({ categories, shops: rows.map((r) => r.id) });
}

/** Re-run the keyword rules on one shop's categories and products (AI and admin answers stay). */
export const POST = workerRoute(recategorizeRequest, ({ shopId }) => recategorizeAll(shopId));
