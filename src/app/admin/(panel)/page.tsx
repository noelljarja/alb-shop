import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { actionsUrl, githubConfigured } from "@/lib/github";
import { Badge, Card, timeAgo } from "../ui";

export default async function Dashboard() {
  const [byStatus, [products], [pending], [unmapped], runs, errors, [clicks]] = await Promise.all([
    db.select({ status: schema.shops.status, n: sql<number>`COUNT(*)` }).from(schema.shops).groupBy(schema.shops.status),
    db.select({ n: sql<number>`COUNT(*)` }).from(schema.products).where(eq(schema.products.active, true)),
    db.select({ n: sql<number>`COUNT(*)` }).from(schema.shopCandidates).where(eq(schema.shopCandidates.status, "pending")),
    db.select({ n: sql<number>`COUNT(*)` }).from(schema.shopCategories).where(sql`${schema.shopCategories.mappedCategoryId} IS NULL`),
    db
      .select({ run: schema.syncRuns, shopName: schema.shops.name })
      .from(schema.syncRuns)
      .leftJoin(schema.shops, eq(schema.shops.id, schema.syncRuns.shopId))
      .orderBy(desc(schema.syncRuns.startedAt))
      .limit(25),
    db
      .select({ id: schema.shops.id, name: schema.shops.name, error: schema.shops.lastError, n: schema.shops.consecutiveErrors })
      .from(schema.shops)
      .where(sql`${schema.shops.lastError} IS NOT NULL`)
      .orderBy(desc(schema.shops.consecutiveErrors))
      .limit(15),
    db.select({ n: sql<number>`COALESCE(SUM(count), 0)` }).from(schema.productClicks).where(sql`day >= CURRENT_DATE - INTERVAL 7 DAY`),
  ]);
  const status = Object.fromEntries(byStatus.map((s) => [s.status, Number(s.n)]));
  const stat = (label: string, value: number | string, href?: string) => (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="text-stone-500">{label}</div>
      <div className="text-2xl font-bold">{href ? <Link href={href} className="hover:underline">{value}</Link> : value}</div>
    </div>
  );

  return (
    <>
      <h1 className="text-xl font-bold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stat("Active shops", status.active ?? 0, "/admin/shops?status=active")}
        {stat("Shops with errors", status.error ?? 0, "/admin/shops?status=error")}
        {stat("Paused", status.paused ?? 0, "/admin/shops?status=paused")}
        {stat("Active products", Number(products.n).toLocaleString())}
        {stat("Candidates to review", Number(pending.n), "/admin/candidates")}
        {stat("Unmapped shop categories", Number(unmapped.n), "/admin/categories")}
      </div>
      <p className="text-stone-500">
        Clicks to shops in the last 7 days: <b>{Number(clicks.n)}</b>
        {" · "}
        Worker: {githubConfigured() ? <a className="underline" href={actionsUrl()!} target="_blank">GitHub Actions ↗</a> : "GitHub dispatch not configured (scheduled runs still work)"}
      </p>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card title="Recent sync runs">
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-1">Shop</th>
                  <th>Status</th>
                  <th>Products</th>
                  <th>Pages</th>
                  <th>Removed</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {runs.map(({ run, shopName }) => (
                  <tr key={run.id} className="border-t border-stone-100">
                    <td className="py-1.5"><Link href={`/admin/shops/${run.shopId}`} className="hover:underline">{shopName ?? run.shopId}</Link></td>
                    <td><Badge>{run.status}</Badge></td>
                    <td>{run.upserted}</td>
                    <td>{run.pages}</td>
                    <td>{run.deactivated}</td>
                    <td className="text-stone-500">
                      {run.githubRunUrl ? <a href={run.githubRunUrl} target="_blank" className="hover:underline">{timeAgo(run.startedAt)}</a> : timeAgo(run.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <Card title="Shops with errors">
          <ul className="space-y-2">
            {errors.map((e) => (
              <li key={e.id}>
                <Link href={`/admin/shops/${e.id}`} className="font-medium hover:underline">{e.name}</Link>
                <span className="text-stone-400"> ×{e.n}</span>
                <p className="line-clamp-2 text-xs text-red-700">{e.error}</p>
              </li>
            ))}
            {!errors.length && <li className="text-stone-500">No errors 🎉</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
