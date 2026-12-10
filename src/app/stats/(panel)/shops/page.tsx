import { asPeriod, getShopStats, getTopProducts, SOURCES } from "@/lib/stats";
import { BarCell, fmt, Panel, PeriodSwitch } from "../../ui";

const SOURCE_LABEL: Record<(typeof SOURCES)[number], string> = {
  search: "From search",
  category: "From categories",
  shop: "From shop page",
  home: "From home page",
  other: "Other / earlier",
};

export default async function ShopStatsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const days = asPeriod((await searchParams).days);
  const [shops, products] = await Promise.all([getShopStats(days), getTopProducts(days)]);
  const maxClicks = Math.max(0, ...shops.map((s) => s.clicks));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Shops & products</h1>
        <PeriodSwitch path="/stats/shops" days={days} />
      </div>

      <Panel title={`Clicks to each shop, last ${days} days`} note="Where the clicks came from on our site. “Other / earlier” includes clicks from before sources were recorded.">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1.5">Shop</th>
                <th>Clicks</th>
                {SOURCES.map((s) => (
                  <th key={s} className="text-right font-medium">{SOURCE_LABEL[s]}</th>
                ))}
                <th className="text-right">Shop page views</th>
              </tr>
            </thead>
            <tbody>
              {shops.map((s) => (
                <tr key={s.id} className="border-t border-stone-100">
                  <td className="py-1.5">
                    <a href={`/shop/${s.slug}`} target="_blank" className="font-medium hover:text-secondary-deep">{s.name}</a>
                  </td>
                  <td><BarCell value={s.clicks} max={maxClicks} color="#FE6337" /></td>
                  {SOURCES.map((src) => (
                    <td key={src} className="text-right tabular-nums text-stone-600">{s.bySource[src] ? fmt(s.bySource[src]) : "–"}</td>
                  ))}
                  <td className="text-right tabular-nums text-stone-600">{fmt(s.pageViews)}</td>
                </tr>
              ))}
              {!shops.length && (
                <tr>
                  <td className="py-2 text-stone-500">No clicks recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title={`Most clicked products, last ${days} days`}>
        <ol className="divide-y divide-stone-100">
          {products.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 py-2">
              <span className="w-6 text-right text-xs tabular-nums text-stone-400">{i + 1}</span>
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded object-contain" />
              ) : (
                <span className="h-10 w-10 shrink-0 rounded bg-stone-100" />
              )}
              <div className="min-w-0 flex-1">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="line-clamp-1 font-medium hover:text-secondary-deep">{p.name}</a>
                <p className="text-xs text-stone-500">{p.shop}</p>
              </div>
              <span className="tabular-nums">{fmt(p.clicks)} clicks</span>
            </li>
          ))}
          {!products.length && <li className="py-2 text-stone-500">No clicks recorded yet.</li>}
        </ol>
      </Panel>
    </>
  );
}
