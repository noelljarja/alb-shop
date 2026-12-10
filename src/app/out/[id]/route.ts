import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

/** Count the click and redirect to the product page on the shop. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const productId = Number(id);
  const home = new URL("/", req.url);
  if (!Number.isInteger(productId) || productId <= 0) return NextResponse.redirect(home, 302);
  const [p] = await db
    .select({ url: schema.products.url, shopId: schema.products.shopId })
    .from(schema.products)
    .where(eq(schema.products.id, productId));
  if (!p) return NextResponse.redirect(home, 302);

  // Skip obvious bots so counts reflect people.
  const ua = req.headers.get("user-agent") ?? "";
  if (!/bot|crawl|spider|slurp|preview/i.test(ua)) {
    try {
      await db.execute(sql`
        INSERT INTO product_clicks (product_id, shop_id, day, count) VALUES (${productId}, ${p.shopId}, CURRENT_DATE, 1)
        ON DUPLICATE KEY UPDATE count = count + 1`);
      await db.update(schema.products).set({ clicks: sql`clicks + 1` }).where(eq(schema.products.id, productId));
    } catch (err) {
      console.error("[out] click count failed", err);
    }
  }

  const target = new URL(p.url);
  target.searchParams.set("utm_source", "dyqaneshqip");
  target.searchParams.set("utm_medium", "referral");
  return NextResponse.redirect(target.toString(), { status: 302, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
