import { asPeriod, getCategoryStats } from "@/lib/stats";
import { BarCell, fmt, Panel, pct, PeriodSwitch } from "../../ui";
import { CategoryIcon } from "@/components/CategoryIcon";

export default async function CategoryStatsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const days = asPeriod((await searchParams).days);
  const cats = await getCategoryStats(days);
  const maxClicks = Math.max(0, ...cats.map((c) => c.clicks));
  const maxViews = Math.max(0, ...cats.map((c) => c.views));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Categories</h1>
        <PeriodSwitch path="/stats/categories" days={days} />
      </div>
      <Panel
        title={`Most used categories, last ${days} days`}
        note="Views: visits to the category page. Clicks: clicks to shops on products in the category, from any page. Click a row to see its subcategories."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1.5">Category</th>
                <th>Clicks to shops</th>
                <th>Page views</th>
                <th className="text-right">Clicks per view</th>
                <th className="text-right">Products</th>
              </tr>
            </thead>
            {cats.map((c) => (
              <tbody key={c.id} className="border-t border-stone-100">
                <tr>
                  <td className="py-2">
                    <details className="group">
                      <summary className="cursor-pointer font-medium marker:text-stone-400">
                        <CategoryIcon slug={c.slug} className="mr-1.5 inline h-4 w-4 align-[-3px] text-primary" />{c.name}
                      </summary>
                      {c.children.length > 0 && (
                        <table className="mt-2 w-full text-xs text-stone-600">
                          <tbody>
                            {c.children.map((s) => (
                              <tr key={s.id}>
                                <td className="py-0.5 pl-4">{s.name}</td>
                                <td className="text-right tabular-nums">{fmt(s.clicks)} clicks</td>
                                <td className="pl-3 text-right tabular-nums">{fmt(s.views)} views</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </details>
                  </td>
                  <td className="align-top py-2"><BarCell value={c.clicks} max={maxClicks} color="#FE6337" /></td>
                  <td className="align-top py-2"><BarCell value={c.views} max={maxViews} /></td>
                  <td className="align-top py-2 text-right tabular-nums">{c.views ? (c.clicks / c.views).toFixed(2) : "–"}</td>
                  <td className="align-top py-2 text-right tabular-nums text-stone-500">{fmt(c.products)}</td>
                </tr>
              </tbody>
            ))}
          </table>
        </div>
        <p className="mt-3 text-xs text-stone-500">
          Share of all clicks in the top 3: {pct(cats.slice(0, 3).reduce((s, c) => s + c.clicks, 0), cats.reduce((s, c) => s + c.clicks, 0))}
        </p>
      </Panel>
    </>
  );
}
