import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { getCategoryTree } from "./queries";

/** Queries for the /stats area. All work on the daily aggregate tables (see lib/tracking.ts). */

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];
export const asPeriod = (v: string | undefined): Period => (PERIODS.includes(Number(v) as Period) ? (Number(v) as Period) : 30);

type Row = Record<string, unknown>;
async function rows<T>(query: SQL): Promise<T[]> {
  const res = (await db.execute(query)) as unknown as [Row[], unknown];
  return res[0] as T[];
}
const n = (v: unknown) => Number(v ?? 0);

/** Range condition on a `day` column: the current period, or the one before it. */
function inRange(days: number, previous = false): SQL {
  return previous
    ? sql`day BETWEEN CURDATE() - INTERVAL ${2 * days - 1} DAY AND CURDATE() - INTERVAL ${days} DAY`
    : sql`day >= CURDATE() - INTERVAL ${days - 1} DAY`;
}

// ---------- overview ----------

export interface Totals {
  visitors: number;
  pageViews: number;
  searches: number;
  clicks: number;
}

async function totals(days: number, previous: boolean): Promise<Totals> {
  const r = inRange(days, previous);
  const [[v], [p], [s], [c]] = await Promise.all([
    rows<Row>(sql`SELECT COUNT(*) AS n FROM daily_visitors WHERE ${r}`),
    rows<Row>(sql`SELECT COALESCE(SUM(views),0) AS n FROM page_views WHERE ${r}`),
    rows<Row>(sql`SELECT COALESCE(SUM(searches),0) AS n FROM search_queries WHERE ${r}`),
    rows<Row>(sql`SELECT COALESCE(SUM(count),0) AS n FROM product_clicks WHERE ${r}`),
  ]);
  return { visitors: n(v.n), pageViews: n(p.n), searches: n(s.n), clicks: n(c.n) };
}

export interface DayPoint {
  day: string;
  visitors: number;
  pageViews: number;
  clicks: number;
}

export async function getOverview(days: Period) {
  const [current, previous, v, p, c] = await Promise.all([
    totals(days, false),
    totals(days, true),
    rows<Row>(sql`SELECT DATE_FORMAT(day,'%Y-%m-%d') AS day, COUNT(*) AS n FROM daily_visitors WHERE ${inRange(days)} GROUP BY day`),
    rows<Row>(sql`SELECT DATE_FORMAT(day,'%Y-%m-%d') AS day, SUM(views) AS n FROM page_views WHERE ${inRange(days)} GROUP BY day`),
    rows<Row>(sql`SELECT DATE_FORMAT(day,'%Y-%m-%d') AS day, SUM(count) AS n FROM product_clicks WHERE ${inRange(days)} GROUP BY day`),
  ]);
  const map = (list: Row[]) => new Map(list.map((r) => [String(r.day), n(r.n)]));
  const [vm, pm, cm] = [map(v), map(p), map(c)];
  // One point per day, oldest first, including days without data.
  const series: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    series.push({ day, visitors: vm.get(day) ?? 0, pageViews: pm.get(day) ?? 0, clicks: cm.get(day) ?? 0 });
  }
  const pages = await rows<Row>(sql`SELECT kind, SUM(views) AS views FROM page_views WHERE ${inRange(days)} GROUP BY kind ORDER BY views DESC`);
  return { current, previous, series, byKind: pages.map((r) => ({ kind: String(r.kind), views: n(r.views) })) };
}

// ---------- categories ----------

export interface CategoryStat {
  id: number;
  slug: string;
  name: string;
  icon: string | null;
  views: number;
  clicks: number;
  products: number;
  children: CategoryStat[];
}

export async function getCategoryStats(days: Period): Promise<CategoryStat[]> {
  const [tree, views, clicks] = await Promise.all([
    getCategoryTree(),
    rows<Row>(sql`SELECT \`key\` AS slug, SUM(views) AS n FROM page_views WHERE kind = 'category' AND ${inRange(days)} GROUP BY \`key\``),
    rows<Row>(sql`
      SELECT p.category_id AS id, SUM(c.count) AS n FROM product_clicks c JOIN products p ON p.id = c.product_id
      WHERE c.day >= CURDATE() - INTERVAL ${days - 1} DAY AND p.category_id IS NOT NULL GROUP BY p.category_id`),
  ]);
  const viewMap = new Map(views.map((r) => [String(r.slug), n(r.n)]));
  const clickMap = new Map(clicks.map((r) => [n(r.id), n(r.n)]));
  const stat = (c: { id: number; slug: string; nameEn: string; icon: string | null; count: number }): CategoryStat => ({
    id: c.id,
    slug: c.slug,
    name: c.nameEn,
    icon: c.icon,
    views: viewMap.get(c.slug) ?? 0,
    clicks: clickMap.get(c.id) ?? 0,
    products: c.count,
    children: [],
  });
  return tree.top
    .map((t) => {
      const children = t.children.map(stat).sort((a, b) => b.clicks - a.clicks || b.views - a.views);
      const top = stat(t);
      // Views and clicks on the parent include its subcategories.
      top.views += children.reduce((s, c) => s + c.views, 0);
      top.clicks += children.reduce((s, c) => s + c.clicks, 0);
      top.children = children;
      return top;
    })
    .sort((a, b) => b.clicks - a.clicks || b.views - a.views);
}

// ---------- searches ----------

export interface QueryStat {
  query: string;
  searches: number;
  clicks: number;
  zeroResults: number;
}

export async function getSearchStats(days: Period) {
  const r = inRange(days);
  const [top, zero] = await Promise.all([
    rows<Row>(sql`
      SELECT query, SUM(searches) AS searches, SUM(clicks) AS clicks, SUM(zero_results) AS zero FROM search_queries
      WHERE ${r} GROUP BY query HAVING SUM(searches) > 0 ORDER BY searches DESC, clicks DESC LIMIT 50`),
    rows<Row>(sql`
      SELECT query, SUM(searches) AS searches, SUM(clicks) AS clicks, SUM(zero_results) AS zero FROM search_queries
      WHERE ${r} GROUP BY query HAVING SUM(zero_results) > 0 ORDER BY zero DESC LIMIT 30`),
  ]);
  const map = (list: Row[]): QueryStat[] =>
    list.map((x) => ({ query: String(x.query), searches: n(x.searches), clicks: n(x.clicks), zeroResults: n(x.zero) }));
  return { top: map(top), zero: map(zero) };
}

/** Shops whose products were clicked after searching for this query. */
export async function getQueryShops(days: Period, query: string) {
  const list = await rows<Row>(sql`
    SELECT s.name, s.slug, SUM(c.count) AS clicks FROM click_sources c JOIN shops s ON s.id = c.shop_id
    WHERE c.query = ${query} AND c.day >= CURDATE() - INTERVAL ${days - 1} DAY
    GROUP BY s.id ORDER BY clicks DESC LIMIT 20`);
  return list.map((x) => ({ name: String(x.name), slug: String(x.slug), clicks: n(x.clicks) }));
}

// ---------- shops & products ----------

export const SOURCES = ["search", "category", "shop", "home", "other"] as const;

export interface ShopStat {
  id: number;
  name: string;
  slug: string;
  pageViews: number;
  clicks: number;
  bySource: Record<(typeof SOURCES)[number], number>;
}

export async function getShopStats(days: Period): Promise<ShopStat[]> {
  const [totalsRows, sourceRows, viewRows] = await Promise.all([
    rows<Row>(sql`
      SELECT s.id, s.name, s.slug, SUM(c.count) AS clicks FROM product_clicks c JOIN shops s ON s.id = c.shop_id
      WHERE c.day >= CURDATE() - INTERVAL ${days - 1} DAY GROUP BY s.id ORDER BY clicks DESC LIMIT 100`),
    rows<Row>(sql`SELECT shop_id, source, SUM(count) AS n FROM click_sources WHERE ${inRange(days)} GROUP BY shop_id, source`),
    rows<Row>(sql`SELECT \`key\` AS slug, SUM(views) AS n FROM page_views WHERE kind = 'shop' AND ${inRange(days)} GROUP BY \`key\``),
  ]);
  const views = new Map(viewRows.map((r) => [String(r.slug), n(r.n)]));
  return totalsRows.map((r) => {
    const id = n(r.id);
    const bySource = Object.fromEntries(SOURCES.map((s) => [s, 0])) as ShopStat["bySource"];
    for (const s of sourceRows) if (n(s.shop_id) === id) bySource[s.source as keyof typeof bySource] += n(s.n);
    // Clicks recorded before sources were tracked count as "other".
    const known = SOURCES.reduce((sum, s) => sum + bySource[s], 0);
    bySource.other += Math.max(0, n(r.clicks) - known);
    return { id, name: String(r.name), slug: String(r.slug), pageViews: views.get(String(r.slug)) ?? 0, clicks: n(r.clicks), bySource };
  });
}

export async function getTopProducts(days: Period, limit = 30) {
  const list = await rows<Row>(sql`
    SELECT p.id, p.name, p.url, p.image_url, s.name AS shop, SUM(c.count) AS clicks
    FROM product_clicks c JOIN products p ON p.id = c.product_id JOIN shops s ON s.id = p.shop_id
    WHERE c.day >= CURDATE() - INTERVAL ${days - 1} DAY
    GROUP BY p.id, s.id ORDER BY clicks DESC LIMIT ${limit}`);
  return list.map((x) => ({ id: n(x.id), name: String(x.name), url: String(x.url), imageUrl: x.image_url ? String(x.image_url) : null, shop: String(x.shop), clicks: n(x.clicks) }));
}
