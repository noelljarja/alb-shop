import { and, asc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { mapCategories, rerunCategorizer, resetAiCategories } from "../../actions";
import { button, buttonLight, Flash, input } from "../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

/** Map shop categories onto the global tree, one by one or in bulk. */
export default async function CategoryMapping({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view = sp.view === "all" ? "all" : "unmapped";
  const conds: SQL[] = [];
  if (view === "unmapped") conds.push(isNull(schema.shopCategories.mappedCategoryId));
  if (sp.shop) conds.push(eq(schema.shopCategories.shopId, Number(sp.shop)));
  if (sp.q) conds.push(sql`${schema.shopCategories.path} LIKE ${`%${sp.q}%`}`);

  const productCount = sql<number>`(SELECT COUNT(*) FROM products p WHERE p.shop_category_id = ${schema.shopCategories.id} AND p.active = 1)`;
  const [rows, cats, shops] = await Promise.all([
    db
      .select({ sc: schema.shopCategories, shopName: schema.shops.name, n: productCount })
      .from(schema.shopCategories)
      .innerJoin(schema.shops, eq(schema.shops.id, schema.shopCategories.shopId))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(sql`3 DESC`)
      .limit(300),
    db.select().from(schema.categories).orderBy(asc(schema.categories.sort)),
    db.select({ id: schema.shops.id, name: schema.shops.name }).from(schema.shops).orderBy(asc(schema.shops.name)),
  ]);
  const tops = cats.filter((c) => !c.parentId);
  const options = tops.flatMap((t) => [
    { id: t.id, label: `${t.icon ?? ""} ${t.nameEn}` },
    ...cats.filter((c) => c.parentId === t.id).map((c) => ({ id: c.id, label: `   — ${c.nameEn}` })),
  ]);
  const mappedName = new Map(cats.map((c) => [c.id, c.nameEn]));

  const CategorySelect = ({ name, value }: { name: string; value?: number | null }) => (
    <select name={name} defaultValue={value ?? ""} className={`${input} max-w-xs`}>
      <option value="">— none (Other) —</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </select>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Category mapping</h1>
        <div className="flex flex-wrap gap-2">
          <form action={rerunCategorizer}>
            <SubmitButton className={buttonLight} title="Re-apply keyword rules to every category not mapped by hand or by the AI review" pendingLabel="Re-mapping… (can take a minute)">Re-run automatic mapping</SubmitButton>
          </form>
          <form action={resetAiCategories}>
            <SubmitButton className={buttonLight} title="Drop all AI review answers; the keyword rules decide again and the next review may look again" pendingLabel="Resetting…" confirm="Drop all AI category answers? The keyword rules decide again.">Reset AI mappings</SubmitButton>
          </form>
        </div>
      </div>
      <Flash msg={sp.msg} />
      <p className="text-stone-500">
        Each shop has its own categories. They are mapped automatically by keywords (edit them under Category tree). A weekly AI review (optional, see DEPLOY.md) maps what the rules cannot. Mapping by hand here always wins and updates the shop's products immediately. "Mixed" categories hold several departments; their products are sorted by name.
      </p>
      <form className="flex flex-wrap gap-2">
        <select name="view" defaultValue={view} className={`${input} max-w-40`}>
          <option value="unmapped">Unmapped only</option>
          <option value="all">All</option>
        </select>
        <select name="shop" defaultValue={sp.shop ?? ""} className={`${input} max-w-56`}>
          <option value="">All shops</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <input name="q" defaultValue={sp.q} placeholder="Search path" className={`${input} max-w-56`} />
        <SubmitButton className={button} pendingLabel="Loading…">Filter</SubmitButton>
      </form>

      <form action={mapCategories} className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-white p-3">
          <span className="font-medium">Map selected to</span>
          <CategorySelect name="categoryId" />
          <SubmitButton className={button}>Apply to selected</SubmitButton>
        </div>
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-left">
            <thead className="bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="w-8 px-3 py-2"></th>
                <th className="px-3">Shop category</th>
                <th className="px-3">Shop</th>
                <th className="px-3 text-right">Products</th>
                <th className="px-3">Mapped to</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ sc, shopName, n }) => (
                <tr key={sc.id} className="border-t border-stone-100">
                  <td className="px-3 py-1.5"><input type="checkbox" name="ids" value={sc.id} /></td>
                  <td className="px-3 py-1.5">{sc.url ? <a href={sc.url} target="_blank" className="hover:underline">{sc.path ?? sc.name}</a> : sc.path ?? sc.name}</td>
                  <td className="px-3 py-1.5 text-stone-600">{shopName}</td>
                  <td className="px-3 py-1.5 text-right">{Number(n)}</td>
                  <td className="px-3 py-1.5">
                    {sc.mappedCategoryId ? mappedName.get(sc.mappedCategoryId) : <span className="text-amber-700">unmapped</span>}
                    {sc.mappingSource === "admin" && <span className="text-xs text-stone-400"> (manual)</span>}
                    {sc.mappingSource === "ai" && <span className="text-xs text-violet-600"> (AI)</span>}
                    {sc.mixed && <span className="text-xs text-amber-700"> (mixed)</span>}
                    {sc.conflicts > 0 && <span className="text-xs text-stone-400" title="Products whose name points to another department"> · {sc.conflicts} conflicts</span>}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-stone-500">Nothing to map 🎉</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </form>
    </>
  );
}
