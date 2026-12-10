import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { previewSelectors, previewShop } from "@/lib/preview";
import { githubConfigured } from "@/lib/github";
import { deleteShop, setShopStatus, syncNow, updateShop } from "../../../actions";
import { Badge, button, buttonLight, Card, Flash, input, PreviewTable, timeAgo } from "../../../ui";
import { ShopForm } from "../ShopForm";
import { SubmitButton } from "@/app/admin/SubmitButton";

export const maxDuration = 100;

export default async function ShopAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const [shop] = await db.select().from(schema.shops).where(eq(schema.shops.id, id));
  if (!shop) notFound();

  const [runs, cats] = await Promise.all([
    db.select().from(schema.syncRuns).where(eq(schema.syncRuns.shopId, id)).orderBy(desc(schema.syncRuns.startedAt)).limit(15),
    db
      .select({ sc: schema.shopCategories, n: sql<number>`(SELECT COUNT(*) FROM products p WHERE p.shop_category_id = ${schema.shopCategories.id} AND p.active = 1)`, mapped: schema.categories.nameEn })
      .from(schema.shopCategories)
      .leftJoin(schema.categories, eq(schema.categories.id, schema.shopCategories.mappedCategoryId))
      .where(eq(schema.shopCategories.shopId, id))
      .orderBy(desc(sql`2`))
      .limit(60),
  ]);

  const usesSelectors = Boolean(shop.adapterConfig?.selectors && shop.adapterConfig.listingUrls?.length);
  const preview = sp.preview
    ? usesSelectors
      ? await previewSelectors(shop.adapterConfig!.listingUrls![0], shop.adapterConfig!, shop.currency)
      : await previewShop(shop, 60_000)
    : null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/shops" className="text-stone-500 hover:underline">← Shops</Link>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            {shop.name} <Badge>{shop.status}</Badge>
          </h1>
          <p className="text-stone-500">
            <a href={shop.url} target="_blank" className="hover:underline">{shop.url} ↗</a> · <a href={`/shop/${shop.slug}`} target="_blank" className="hover:underline">public page ↗</a> · {shop.productCount.toLocaleString()} products · source: {shop.source}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/shops/${id}?preview=1`} className={buttonLight}>Test preview</Link>
          <form action={syncNow.bind(null, id, false)}>
            <SubmitButton className={button} title={githubConfigured() ? "Starts the GitHub workflow for this shop" : "Marks the shop due for the next scheduled run"}>Sync now</SubmitButton>
          </form>
          <form action={syncNow.bind(null, id, true)}>
            <SubmitButton className={buttonLight} title="Discard the saved cursor and start a full pass">Restart full sync</SubmitButton>
          </form>
          <form action={setShopStatus.bind(null, id, shop.status === "paused" ? "active" : "paused")}>
            <SubmitButton className={buttonLight}>{shop.status === "paused" ? "Activate" : "Pause"}</SubmitButton>
          </form>
        </div>
      </div>
      <Flash msg={sp.msg} />
      {shop.lastError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-red-800">Last error ({shop.consecutiveErrors}×): {shop.lastError}</div>}

      {preview && (
        <Card title={`Test preview: ${preview.adapter} adapter, ${(preview.ms / 1000).toFixed(1)}s${preview.morePages ? ", more pages available" : ""}`}>
          {preview.error && <p className="mb-2 text-amber-700">{preview.error}</p>}
          <PreviewTable products={preview.products} />
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card title="Settings">
            <ShopForm action={updateShop.bind(null, id)} submitLabel="Save" isEdit values={shop} />
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Sync status">
            <dl className="grid grid-cols-2 gap-y-1">
              <dt className="text-stone-500">Platform</dt>
              <dd>{shop.platform}{shop.needsBrowser ? " · browser" : ""}</dd>
              <dt className="text-stone-500">Detected</dt>
              <dd>{shop.detectedAt ? timeAgo(shop.detectedAt) : "not yet"}</dd>
              <dt className="text-stone-500">Last full sync</dt>
              <dd>{timeAgo(shop.lastSyncedAt)}</dd>
              <dt className="text-stone-500">Next sync</dt>
              <dd>{timeAgo(shop.nextSyncAt)}</dd>
              <dt className="text-stone-500">Pass in progress</dt>
              <dd className="break-all">{shop.syncCursor ? JSON.stringify(shop.syncCursor) : "no"}</dd>
              <dt className="text-stone-500">Leased</dt>
              <dd>{shop.leaseUntil && shop.leaseUntil > new Date() ? `until ${shop.leaseUntil.toISOString().slice(11, 16)} UTC` : "no"}</dd>
            </dl>
          </Card>
          <Card title="Recent runs">
            <ul className="space-y-1.5">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <Badge>{r.status}</Badge>
                  <span>{r.upserted} products, {r.pages} pages</span>
                  <span className="text-stone-500">{r.githubRunUrl ? <a href={r.githubRunUrl} target="_blank" className="hover:underline">{timeAgo(r.startedAt)}</a> : timeAgo(r.startedAt)}</span>
                  {r.error && <p className="w-full text-xs text-red-700">{r.error}</p>}
                </li>
              ))}
              {!runs.length && <li className="text-stone-500">No runs yet</li>}
            </ul>
          </Card>
          <Card title="Shop categories" actions={<Link href={`/admin/categories?shop=${id}`} className="text-xs underline">Map</Link>}>
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {cats.map(({ sc, n, mapped }) => (
                <li key={sc.id} className="flex justify-between gap-2">
                  <span className="truncate" title={sc.path ?? sc.name}>{sc.path ?? sc.name}</span>
                  <span className={`shrink-0 text-xs ${mapped ? "text-stone-500" : "text-amber-700"}`}>{mapped ?? "unmapped"} · {Number(n)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Danger zone">
            <form action={deleteShop.bind(null, id)} className="space-y-2">
              <p className="text-stone-600">Deletes the shop and all its products. Type DELETE to confirm.</p>
              <input name="confirm" className={input} placeholder="DELETE" />
              <SubmitButton className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800" pendingLabel="Deleting…">Delete shop</SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
