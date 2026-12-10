import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { asClickSource, recordClickSource, shouldCount } from "@/lib/tracking";

export const dynamic = "force-dynamic";

/** Count the click and redirect to the product page on the shop. ?src= and ?q= say where the click came from. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const productId = Number(id);
  const home = new URL("/", req.url);
  if (!Number.isInteger(productId) || productId <= 0) return NextResponse.redirect(home, 302);
  const [p] = await db
    .select({ url: schema.products.url, shopId: schema.products.shopId, categoryId: schema.products.categoryId })
    .from(schema.products)
    .where(eq(schema.products.id, productId));
  if (!p) return NextResponse.redirect(home, 302);

  // Count people only: no bots, and not the admin or stats viewers.
  if (shouldCount(req)) {
    const url = new URL(req.url);
    try {
      await db.execute(sql`
        INSERT INTO product_clicks (product_id, shop_id, day, count) VALUES (${productId}, ${p.shopId}, CURRENT_DATE, 1)
        ON DUPLICATE KEY UPDATE count = count + 1`);
      await db.update(schema.products).set({ clicks: sql`clicks + 1` }).where(eq(schema.products.id, productId));
      await recordClickSource(p.shopId, p.categoryId, asClickSource(url.searchParams.get("src")), url.searchParams.get("q"));
    } catch (err) {
      console.error("[out] click count failed", err);
    }
  }

  const target = new URL(p.url);
  target.searchParams.set("utm_source", "kutablej");
  target.searchParams.set("utm_medium", "referral");
  return NextResponse.redirect(target.toString(), { status: 302, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
