import { asPeriod, getOverview } from "@/lib/stats";
import { DailyBars, fmt, Panel, pct, PeriodSwitch, StatTile } from "../ui";

const KIND_LABEL: Record<string, string> = { home: "Home page", category: "Category pages", shop: "Shop pages", search: "Search results", other: "Other pages" };

export default async function StatsOverview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const days = asPeriod((await searchParams).days);
  const { current, previous, series, byKind } = await getOverview(days);
  const totalViews = byKind.reduce((s, k) => s + k.views, 0);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Overview</h1>
        <PeriodSwitch path="/stats" days={days} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Visitors" value={current.visitors} previous={previous.visitors} days={days} />
        <StatTile label="Page views" value={current.pageViews} previous={previous.pageViews} days={days} />
        <StatTile label="Searches" value={current.searches} previous={previous.searches} days={days} />
        <StatTile label="Clicks to shops" value={current.clicks} previous={previous.clicks} days={days} />
      </div>
      <p className="text-xs text-stone-500">
        Visitors are counted once per day, without cookies (a visitor on 3 days counts 3 times). Clicks per visitor: <b>{current.visitors ? (current.clicks / current.visitors).toFixed(2) : "–"}</b>.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Visitors per day, last ${days} days`}>
          <DailyBars label="Visitors" color="#4164FE" points={series.map((p) => ({ day: p.day, value: p.visitors }))} />
        </Panel>
        <Panel title={`Clicks to shops per day, last ${days} days`}>
          <DailyBars label="Clicks" color="#FE6337" points={series.map((p) => ({ day: p.day, value: p.clicks }))} />
        </Panel>
      </div>
      <Panel title="Page views by page type">
        <table className="w-full max-w-lg">
          <tbody>
            {byKind.map((k) => (
              <tr key={k.kind} className="border-t border-stone-100">
                <td className="py-1.5">{KIND_LABEL[k.kind] ?? k.kind}</td>
                <td className="text-right tabular-nums">{fmt(k.views)}</td>
                <td className="w-20 text-right text-stone-500">{pct(k.views, totalViews)}</td>
              </tr>
            ))}
            {!byKind.length && (
              <tr>
                <td className="text-stone-500">No visits recorded yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Panel>
    </>
  );
}
