import Link from "next/link";
import { asPeriod, getQueryShops, getSearchStats } from "@/lib/stats";
import { normalizeQuery } from "@/shared/normalize";
import { BarCell, fmt, Panel, pct, PeriodSwitch } from "../../ui";

export default async function SearchStatsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const days = asPeriod(sp.days);
  const selected = normalizeQuery(sp.q);
  const [{ top, zero }, shops] = await Promise.all([getSearchStats(days), selected ? getQueryShops(days, selected) : Promise.resolve([])]);
  const maxSearches = Math.max(0, ...top.map((q) => q.searches));
  const link = (q: string) => `/stats/searches?${new URLSearchParams({ days: String(days), q })}`;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Searches</h1>
        <PeriodSwitch path="/stats/searches" days={days} extra={selected ? { q: selected } : {}} />
      </div>

      {selected && (
        <Panel title={`Shops clicked after searching “${selected}”`} note="Which shops' products people opened from the results of this search.">
          {shops.length ? (
            <table className="w-full max-w-lg">
              <tbody>
                {shops.map((s) => (
                  <tr key={s.slug} className="border-t border-stone-100">
                    <td className="py-1.5">
                      <a href={`/shop/${s.slug}`} target="_blank" className="hover:text-secondary-deep">{s.name}</a>
                    </td>
                    <td className="text-right tabular-nums">{fmt(s.clicks)} clicks</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-stone-500">No clicks from this search in the last {days} days.</p>
          )}
          <Link href={`/stats/searches?days=${days}`} className="mt-2 inline-block text-xs text-stone-500 hover:text-ink">Close</Link>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title={`Top searches, last ${days} days`} note="Click a search to see which shops people clicked from it. Searches are lower-cased and without ë/ç.">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-xs uppercase text-stone-500">
                  <tr>
                    <th className="py-1.5">Search</th>
                    <th>Searches</th>
                    <th className="text-right">Clicks</th>
                    <th className="text-right">Click rate</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((q) => (
                    <tr key={q.query} className={`border-t border-stone-100 ${q.query === selected ? "bg-canvas" : ""}`}>
                      <td className="py-1.5">
                        <Link href={link(q.query)} className="font-medium hover:text-secondary-deep">{q.query}</Link>
                      </td>
                      <td><BarCell value={q.searches} max={maxSearches} /></td>
                      <td className="text-right tabular-nums">{fmt(q.clicks)}</td>
                      <td className="text-right tabular-nums text-stone-600">{pct(q.clicks, q.searches)}</td>
                    </tr>
                  ))}
                  {!top.length && (
                    <tr>
                      <td className="py-2 text-stone-500">No searches recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        <Panel title="Searches with no results" note="What people look for but the site does not have yet: shops worth adding.">
          <table className="w-full">
            <tbody>
              {zero.map((q) => (
                <tr key={q.query} className="border-t border-stone-100">
                  <td className="py-1.5">{q.query}</td>
                  <td className="text-right tabular-nums text-stone-600">{fmt(q.zeroResults)}×</td>
                </tr>
              ))}
              {!zero.length && (
                <tr>
                  <td className="py-2 text-stone-500">None. Every search found something.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
