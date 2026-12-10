import Link from "next/link";
import { and, asc, eq, like, or, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { SHOP_STATUSES } from "@/db/schema";
import { Badge, button, Flash, input, timeAgo } from "../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

export default async function ShopsAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const conds: SQL[] = [];
  if (sp.status && SHOP_STATUSES.includes(sp.status as (typeof SHOP_STATUSES)[number])) conds.push(eq(schema.shops.status, sp.status as (typeof SHOP_STATUSES)[number]));
  if (sp.q) conds.push(or(like(schema.shops.name, `%${sp.q}%`), like(schema.shops.domain, `%${sp.q}%`))!);
  const shops = await db.select().from(schema.shops).where(conds.length ? and(...conds) : undefined).orderBy(asc(schema.shops.name));

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Shops ({shops.length})</h1>
        <Link href="/admin/shops/new" className={button}>+ Add shop</Link>
      </div>
      <Flash msg={sp.msg} />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name or domain" className={`${input} max-w-xs`} />
        <select name="status" defaultValue={sp.status ?? ""} className={`${input} max-w-40`}>
          <option value="">All statuses</option>
          {SHOP_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <SubmitButton className={button} pendingLabel="Loading…">Filter</SubmitButton>
      </form>
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left">
          <thead className="bg-stone-50 text-xs uppercase text-stone-500">
            <tr>
              <th className="px-3 py-2">Shop</th>
              <th className="px-3">Country</th>
              <th className="px-3">Platform</th>
              <th className="px-3">Status</th>
              <th className="px-3 text-right">Products</th>
              <th className="px-3">Last sync</th>
              <th className="px-3">Next sync</th>
              <th className="px-3">Last error</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => (
              <tr key={s.id} className="border-t border-stone-100 align-top hover:bg-stone-50">
                <td className="px-3 py-2">
                  <Link href={`/admin/shops/${s.id}`} className="font-medium hover:underline">{s.name}</Link>
                  {s.featured && <span title="Featured"> ★</span>}
                  <div className="text-xs text-stone-500">{s.domain}</div>
                </td>
                <td className="px-3 py-2">{s.country}</td>
                <td className="px-3 py-2">
                  {s.platform}
                  {s.needsBrowser && <span className="text-xs text-stone-500"> · browser</span>}
                  {!s.detectedAt && <span className="text-xs text-amber-700"> · not detected</span>}
                </td>
                <td className="px-3 py-2"><Badge>{s.status}</Badge></td>
                <td className="px-3 py-2 text-right">{s.productCount.toLocaleString()}</td>
                <td className="px-3 py-2 text-stone-500">{timeAgo(s.lastSyncedAt)}</td>
                <td className="px-3 py-2 text-stone-500">{s.syncCursor ? "resuming · " : ""}{timeAgo(s.nextSyncAt)}</td>
                <td className="max-w-xs px-3 py-2 text-xs text-red-700"><span className="line-clamp-2">{s.lastError}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
