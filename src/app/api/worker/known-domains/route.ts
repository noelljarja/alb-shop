import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { knownDomains } from "@/lib/ingest";
import { checkWorkerAuth } from "@/lib/worker-auth";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Domains discovery should skip, plus active shop URLs to mine for outbound links. */
export async function GET(req: Request) {
  const denied = checkWorkerAuth(req);
  if (denied) return denied;
  const shopUrls = (await db.select({ url: schema.shops.url }).from(schema.shops).where(eq(schema.shops.status, "active"))).map((r) => r.url);
  const suggestions = await db.select().from(schema.shopSuggestions).where(eq(schema.shopSuggestions.processed, false));
  return NextResponse.json({ domains: await knownDomains(), shopUrls, suggestions: suggestions.map((s) => s.url) });
}
