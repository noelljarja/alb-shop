import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { recategorizeAll } from "@/lib/shops";
import { checkWorkerAuth } from "@/lib/worker-auth";
import { workerRoute } from "@/lib/worker-route";
import { recategorizeRequest } from "@/shared/api";

export const dynamic = "force-dynamic";

/** Shops that have products, for re-sorting one at a time (one request stays inside the host's time limit). */
export async function GET(req: Request) {
  const denied = checkWorkerAuth(req);
  if (denied) return denied;
  const [rows] = (await db.execute(sql`SELECT DISTINCT shop_id AS id FROM products ORDER BY shop_id`)) as unknown as [{ id: number }[]];
  return NextResponse.json({ shops: rows.map((r) => r.id) });
}

/** Re-run the keyword rules on one shop's categories and products (AI and admin answers stay). */
export const POST = workerRoute(recategorizeRequest, ({ shopId }) => recategorizeAll(shopId));
